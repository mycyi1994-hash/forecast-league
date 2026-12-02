// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, stdStorage, StdStorage} from "forge-std/Test.sol";

import {Blitz} from "../src/Blitz.sol";
import {Rounds} from "../src/Rounds.sol";
import {LeagueCore} from "../src/LeagueCore.sol";
import {Scorer} from "../src/Scorer.sol";
import {Stamps} from "../src/Stamps.sol";
import {CardArt} from "../src/CardArt.sol";
import {CardArtData} from "../src/CardArtData.sol";
import {EarlyPass} from "../src/EarlyPass.sol";
import {FinalsPass} from "../src/FinalsPass.sol";
import {SeasonTwoPass} from "../src/SeasonTwoPass.sol";

// The same mocks the unit tests use.
import {BlitzAgentID, BlitzFeedMock, BlitzSquadsMock} from "./Blitz.t.sol";
import {MockAgentID, MockFeed} from "./League.t.sol";
import {MockBal} from "./Extras.t.sol";
import {PassBal} from "./FinalsPass.t.sol";

// Stateful (invariant) tests. Each suite gives the fuzzer a handler: a contract whose functions
// are the moves a player, a keeper or an attacker can make (mint, claim, settle, transfer, let
// time pass, let the feed go quiet, lose an Agent ID). Forge calls them in random order and with
// random arguments, and after every call it checks every `invariant_*` function. The handlers
// keep "ghost" counters of things that must never happen; the invariants read them and also
// re-check the contracts' own state from scratch. See docs/invariants.md.
//
// Each suite runs 256 random sequences of 150 calls (set inline below), so the whole file
// finishes in a few minutes in CI. Raise the depth locally for a longer search, for example:
//   FOUNDRY_INVARIANT_DEPTH=1000 forge test --match-path test/Invariants.t.sol

/// @dev The ABI that Blitz (6h) and Rounds (1h, 1d) share.
interface IMarket {
    function up() external;
    function down() external;
    function mint() external;
    function claim() external;
    function claimFor(address agent) external;
    function settle(uint32 round) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
    function approve(address to, uint256 tokenId) external;
    function ROUND() external view returns (uint256);
    function MAX_LAG() external view returns (uint256);
    function currentRound() external view returns (uint32);
    function lockTime(uint32 round) external view returns (uint256);
    function targetTime(uint32 round) external view returns (uint256);
    function resultOf(uint32 round) external view returns (uint64 p0, uint64 p1, uint8 outcome, bool finished);
    function ticket(uint256 tokenId)
        external
        view
        returns (address holder, uint32 round, bool isUp, uint32 seq, uint8 status);
    function recordOf(address agent)
        external
        view
        returns (uint32 picks, uint32 wins, uint32 losses, uint32 streak, uint32 bestStreak, uint32 unclaimed);
    function balanceOf(address holder) external view returns (uint256);
    function ownerOf(uint256 tokenId) external view returns (address);
    function tokenOfOwnerByIndex(address holder, uint256 index) external view returns (uint256);
    function totalSupply() external view returns (uint256);
    function roundMinted(uint32 round) external view returns (uint32);
    function squadTickets(address captain) external view returns (uint32);
}

// =========================================================================================
// Markets: Blitz and Rounds
// =========================================================================================

contract MarketHandler is Test {
    IMarket public immutable m;
    BlitzAgentID public immutable aid;
    BlitzFeedMock public immutable feed;
    uint256 public immutable len;

    /// @dev actors[0..3] hold an Agent ID (and may lose and regain it); actors[4..5] never do.
    address[] public actors;
    uint256 public constant HOLDERS = 4;
    address public constant CAPTAIN = address(0xCA97);
    mapping(address => bool) public holding;

    // The feed this handler drives, mirrored here so expected results can be computed without
    // trusting the contract's own search.
    uint256[] public feedAt;
    int256[] public feedAnswer;
    uint256 public nextFeedAt;
    int256 public price = 6_000_000_000_000;
    bool public outageOn;

    uint32[] public ticketRounds;
    mapping(uint32 => bool) private _listed;
    mapping(address => mapping(uint32 => bool)) public ghostHas;
    mapping(uint256 => address) public ghostMinter;

    struct Snap {
        bool set;
        uint64 p0;
        uint64 p1;
        uint8 outcome;
        uint64 e0; // expected from the feed history
        uint64 e1;
        uint8 eOutcome;
    }

    mapping(uint32 => Snap) public snaps;
    uint32[] private _pending;

    // Ghost counters of things that must never happen.
    uint256 public mints;
    uint256 public nonHolderMints;
    uint256 public doubleTickets;
    uint256 public transfersSucceeded;
    uint256 public resettles;
    uint256 public resultChanges;

    constructor(IMarket m_, BlitzAgentID aid_, BlitzFeedMock feed_) {
        m = m_;
        aid = aid_;
        feed = feed_;
        len = m_.ROUND();
        for (uint256 i = 0; i < 6; i++) {
            address a = address(uint160(0xA000 + i));
            actors.push(a);
            if (i < HOLDERS) {
                aid_.give(a);
                holding[a] = true;
            }
        }
        nextFeedAt = block.timestamp - 3 hours;
        _grow();
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function ticketRoundCount() external view returns (uint256) {
        return ticketRounds.length;
    }

    function feedCount() external view returns (uint256) {
        return feedAt.length;
    }

    // ------------------------------------------------------------------ moves

    function pick(uint256 actorSeed, uint8 kind) external {
        address who = actors[actorSeed % actors.length];
        uint32 r = m.currentRound();
        bool ok;
        vm.prank(who);
        if (kind % 3 == 0) {
            try m.up() {
                ok = true;
            } catch {}
        } else if (kind % 3 == 1) {
            try m.down() {
                ok = true;
            } catch {}
        } else {
            try m.mint() {
                ok = true;
            } catch {}
        }
        if (!ok) return;
        mints += 1;
        if (!holding[who]) nonHolderMints += 1;
        if (ghostHas[who][r]) doubleTickets += 1;
        ghostHas[who][r] = true;
        ghostMinter[m.totalSupply()] = who;
        if (!_listed[r]) {
            _listed[r] = true;
            ticketRounds.push(r);
            _pending.push(r);
        }
    }

    function passTime(uint256 dt) external {
        dt = bound(dt, 1 minutes, len + len / 2);
        vm.warp(block.timestamp + dt);
        _grow();
        _snap();
    }

    /// @dev The feed stops (about one call in sixteen) or resumes sending updates. An outage makes
    ///      the rounds around it void.
    function outage(uint8 x) external {
        bool on = x % 16 == 0;
        if (outageOn && !on) nextFeedAt = block.timestamp;
        outageOn = on;
    }

    function settle(uint256 seed) external {
        if (ticketRounds.length == 0) return;
        uint32 r = ticketRounds[seed % ticketRounds.length];
        bool was = snaps[r].set;
        try m.settle(r) {
            if (was) resettles += 1;
        } catch {}
        _snap();
    }

    function claim(uint256 callerSeed, uint256 agentSeed, bool forOther) external {
        address caller = actors[callerSeed % actors.length];
        address agent = forOther ? actors[agentSeed % actors.length] : caller;
        vm.prank(caller);
        if (forOther) {
            try m.claimFor(agent) {} catch {}
        } else {
            try m.claim() {} catch {}
        }
        _snap();
    }

    function tryTransfer(uint256 idSeed, uint256 toSeed) external {
        uint256 total = m.totalSupply();
        if (total == 0) return;
        uint256 id = 1 + (idSeed % total);
        address holder = m.ownerOf(id);
        address to = actors[toSeed % actors.length];
        vm.startPrank(holder);
        try m.transferFrom(holder, to, id) {
            transfersSucceeded += 1;
        } catch {}
        try m.approve(to, id) {
            transfersSucceeded += 1;
        } catch {}
        vm.stopPrank();
    }

    function toggleAgentId(uint256 actorSeed) external {
        address who = actors[actorSeed % HOLDERS];
        if (holding[who]) aid.take(who);
        else aid.give(who);
        holding[who] = !holding[who];
    }

    // ---------------------------------------------------------------- helpers

    /// @dev Feed updates every 10 to 40 minutes up to now, unless there is an outage. About one
    ///      update in eight repeats the price, so pushes happen too.
    function _grow() internal {
        if (outageOn) {
            nextFeedAt = block.timestamp + 1;
            return;
        }
        while (nextFeedAt <= block.timestamp) {
            uint256 h = uint256(keccak256(abi.encode(nextFeedAt, feedAt.length)));
            if (h % 8 != 0) {
                int256 step = int256(h % 1_000) - 500; // up to +-0.5%
                price += (price * step) / 100_000;
                if (price <= 0) price = 1;
            }
            feed.push(nextFeedAt, price);
            feedAt.push(nextFeedAt);
            feedAnswer.push(price);
            nextFeedAt += 10 minutes + (h >> 32) % 30 minutes;
        }
    }

    /// @dev Records each result the first time it is seen, with the result a plain reading of the
    ///      feed history gives, and counts any later change.
    function _snap() internal {
        uint256 i = 0;
        while (i < _pending.length) {
            uint32 r = _pending[i];
            (uint64 p0, uint64 p1, uint8 outcome,) = m.resultOf(r);
            if (outcome != 0) {
                (uint64 e0, bool ok0) = _expectedPrice(m.lockTime(r));
                (uint64 e1, bool ok1) = _expectedPrice(m.targetTime(r));
                uint8 eo = (!ok0 || !ok1) ? 4 : e1 > e0 ? 1 : e1 < e0 ? 2 : 3;
                if (eo == 4) {
                    e0 = 0;
                    e1 = 0;
                }
                snaps[r] = Snap(true, p0, p1, outcome, e0, e1, eo);
                _pending[i] = _pending[_pending.length - 1];
                _pending.pop();
            } else {
                i++;
            }
        }
    }

    /// @dev The latest feed update at or before `time`, if it is at most MAX_LAG old.
    function _expectedPrice(uint256 time) internal view returns (uint64, bool) {
        uint256 n = feedAt.length;
        // upper bound: first index with at > time
        uint256 lo = 0;
        uint256 hi = n;
        while (lo < hi) {
            uint256 mid = (lo + hi) / 2;
            if (feedAt[mid] <= time) lo = mid + 1;
            else hi = mid;
        }
        if (lo == 0) return (0, false);
        uint256 at = feedAt[lo - 1];
        if (time - at > m.MAX_LAG()) return (0, false);
        int256 a = feedAnswer[lo - 1];
        if (a <= 0) return (0, false);
        return (uint64(uint256(a)), true);
    }
}

abstract contract MarketInvariants is Test {
    MarketHandler h;
    IMarket m;
    BlitzAgentID aid;
    BlitzFeedMock feed;
    BlitzSquadsMock squads;

    function _deploy() internal virtual returns (address);

    function setUp() public {
        vm.warp(1_795_046_400 + 1 hours);
        aid = new BlitzAgentID();
        feed = new BlitzFeedMock();
        squads = new BlitzSquadsMock();
        m = IMarket(_deploy());
        h = new MarketHandler(m, aid, feed);
        // Two holders play for one squad; their tickets must count for it, and only theirs.
        squads.set(h.actors(0), h.CAPTAIN());
        squads.set(h.actors(1), h.CAPTAIN());
        targetContract(address(h));
    }

    /// Value 0: the market never holds BNB.
    function invariant_marketHoldsNoValue() public view {
        assertEq(address(m).balance, 0);
    }

    /// One ticket per wallet per round: each wallet's tickets are in strictly increasing rounds.
    function invariant_oneTicketPerWalletPerRound() public view {
        assertEq(h.doubleTickets(), 0);
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            uint256 n = m.balanceOf(a);
            uint256 prev;
            for (uint256 k = 0; k < n; k++) {
                (, uint32 r,,,) = m.ticket(m.tokenOfOwnerByIndex(a, k));
                if (k > 0) assertGt(r, prev, "two tickets in one round");
                prev = r;
            }
        }
    }

    /// Only Agent ID holders mint: no mint succeeded for a caller without one at that moment.
    function invariant_onlyAgentIdHoldersMint() public view {
        assertEq(h.nonHolderMints(), 0);
        assertEq(m.balanceOf(h.actors(4)), 0);
        assertEq(m.balanceOf(h.actors(5)), 0);
    }

    /// A settled result never changes, and a settled round cannot be settled again.
    function invariant_settledResultNeverChanges() public view {
        assertEq(h.resettles(), 0);
        for (uint256 i = 0; i < h.ticketRoundCount(); i++) {
            uint32 r = h.ticketRounds(i);
            (bool set, uint64 p0, uint64 p1, uint8 o,,,) = h.snaps(r);
            if (!set) continue;
            (uint64 c0, uint64 c1, uint8 co,) = m.resultOf(r);
            assertEq(c0, p0);
            assertEq(c1, p1);
            assertEq(co, o);
        }
    }

    /// Chainlink-only settlement: every result is exactly what the feed history says (latest
    /// update at or before lock and target time, no older than MAX_LAG, else void).
    function invariant_resultIsWhatTheFeedSays() public view {
        for (uint256 i = 0; i < h.ticketRoundCount(); i++) {
            uint32 r = h.ticketRounds(i);
            (bool set, uint64 p0, uint64 p1, uint8 o, uint64 e0, uint64 e1, uint8 eo) = h.snaps(r);
            if (!set) continue;
            assertEq(o, eo, "outcome differs from the feed");
            assertEq(p0, e0, "lock price differs from the feed");
            assertEq(p1, e1, "target price differs from the feed");
        }
    }

    /// Claims cannot double-count: each wallet's record equals a recount of its claimed tickets.
    function invariant_claimCannotDoubleCount() public view {
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            (uint32 picks, uint32 wins, uint32 losses, uint32 streak, uint32 best, uint32 unclaimed) = m.recordOf(a);
            assertEq(picks, m.balanceOf(a));
            uint256 claimed = picks - unclaimed;
            (uint32 w, uint32 l, uint32 s, uint32 b) = _recount(a, claimed);
            assertEq(wins, w, "wins");
            assertEq(losses, l, "losses");
            assertEq(streak, s, "streak");
            assertEq(best, b, "best streak");
            assertLe(uint256(wins) + losses, claimed);
        }
    }

    /// @dev Wins, losses, streak and best streak from a wallet's first `claimed` tickets, in order.
    ///      A push or a void neither extends nor breaks a streak.
    function _recount(address a, uint256 claimed) internal view returns (uint32 w, uint32 l, uint32 s, uint32 b) {
        for (uint256 k = 0; k < claimed; k++) {
            (,,,, uint8 status) = m.ticket(m.tokenOfOwnerByIndex(a, k));
            assertGt(status, 1, "a claimed ticket has no result");
            if (status == 2) {
                w += 1;
                s += 1;
                if (s > b) b = s;
            } else if (status == 3) {
                l += 1;
                s = 0;
            }
        }
    }

    /// Tickets are soulbound: no transfer or approval ever succeeded and every ticket is still
    /// held by the wallet that minted it.
    function invariant_ticketsAreSoulbound() public view {
        assertEq(h.transfersSucceeded(), 0);
        uint256 total = m.totalSupply();
        for (uint256 id = 1; id <= total; id++) {
            assertEq(m.ownerOf(id), h.ghostMinter(id));
        }
    }

    /// Supply accounting: tickets ever minted = sum of wallets' tickets = sum of rounds' tickets;
    /// the squad count is exactly its members' tickets.
    function invariant_supplyAccounting() public view {
        uint256 total = m.totalSupply();
        assertEq(total, h.mints());
        uint256 sumBalances;
        for (uint256 i = 0; i < h.actorCount(); i++) {
            sumBalances += m.balanceOf(h.actors(i));
        }
        assertEq(sumBalances, total);
        uint256 sumRounds;
        for (uint256 i = 0; i < h.ticketRoundCount(); i++) {
            sumRounds += m.roundMinted(h.ticketRounds(i));
        }
        assertEq(sumRounds, total);
        assertEq(m.squadTickets(h.CAPTAIN()), m.balanceOf(h.actors(0)) + m.balanceOf(h.actors(1)));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract BlitzInvariantTest is MarketInvariants {
    function _deploy() internal override returns (address) {
        return address(new Blitz(address(aid), address(feed), address(squads)));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract RoundsHourlyInvariantTest is MarketInvariants {
    function _deploy() internal override returns (address) {
        return address(new Rounds(address(aid), address(feed), address(squads), 1 hours));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract RoundsDailyInvariantTest is MarketInvariants {
    function _deploy() internal override returns (address) {
        return address(new Rounds(address(aid), address(feed), address(squads), 1 days));
    }
}

// =========================================================================================
// League: LeagueCore (card + daily forecast) and Scorer (settle + score)
// =========================================================================================

contract LeagueHandler is Test {
    LeagueCore public immutable core;
    Scorer public immutable scorer;
    MockFeed[3] public feeds;

    address[] public actors; // actors[0..3] hold an Agent ID, actors[4] does not
    uint256 public constant HOLDERS = 4;

    // Feed history per pair, in time order across phases.
    uint80[][3] private _ids;
    uint256[][3] private _ats;
    uint256[3] public phase;
    uint256[3] private _n; // aggregator round number inside the current phase
    uint256[3] private _next;
    int256[3] private _price;

    uint32[] public epochs;
    mapping(uint32 => bool) private _epochListed;

    // Submissions as made, for the "no edits" check.
    mapping(address => uint32) public ghostSubmissions;
    address[] public subAgent;
    uint32[] public subEpoch;
    bytes32[] public subHash;

    // Scorer rounds once final.
    mapping(bytes32 => bytes32) public finalHash;
    bytes32[] public finalKeys;
    mapping(address => mapping(uint32 => bool)) public ghostScored;
    mapping(address => uint32) public ghostScoredCount;

    uint256 public nonHolderWrites;
    uint256 public doubleSubmissions;
    uint256 public doubleScores;
    uint256 public finalChanged;
    uint256 public challengeRegressed;
    uint256 public settles;
    uint256 public challenges;

    constructor(LeagueCore core_, Scorer scorer_, MockAgentID aid, MockFeed[3] memory feeds_) {
        core = core_;
        scorer = scorer_;
        feeds = feeds_;
        for (uint256 i = 0; i < 5; i++) {
            address a = address(uint160(0xB000 + i));
            actors.push(a);
            if (i < HOLDERS) aid.give(a, "agent");
        }
        _price[0] = 6_000_000_000_000;
        _price[1] = 300_000_000_000;
        _price[2] = 60_000_000_000;
        for (uint256 f = 0; f < 3; f++) {
            phase[f] = 1;
            _next[f] = block.timestamp - 2 hours + f * 7 minutes;
        }
        _grow();
    }

    function epochCount() external view returns (uint256) {
        return epochs.length;
    }

    function subCount() external view returns (uint256) {
        return subAgent.length;
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    // ------------------------------------------------------------------ moves

    function submit(uint256 actorSeed, uint64 a, uint64 b, uint64 c, bool show, uint8 epochSkew) external {
        address who = actors[actorSeed % actors.length];
        uint64[3] memory p;
        // Prices near the market, or 0 to skip a pair.
        p[0] = a % 4 == 0 ? 0 : uint64(uint256(_price[0])) + (a % 1e10) - 5e9;
        p[1] = b % 4 == 0 ? 0 : uint64(uint256(_price[1])) + (b % 1e9) - 5e8;
        p[2] = c % 4 == 0 ? 0 : uint64(uint256(_price[2])) + (c % 1e8) - 5e7;
        uint32 e = core.currentEpoch();
        uint32 expected = epochSkew % 16 == 0 ? e + 1 : e;
        bool had;
        (, uint40 at) = core.submissionOf(who, e);
        had = at != 0;
        vm.prank(who);
        try core.submit(p, show, expected) {
            if (who == actors[4]) nonHolderWrites += 1;
            if (had) doubleSubmissions += 1;
            ghostSubmissions[who] += 1;
            (uint64[3] memory got, uint40 when) = core.submissionOf(who, e);
            subAgent.push(who);
            subEpoch.push(e);
            subHash.push(keccak256(abi.encode(got, when)));
            if (!_epochListed[e]) {
                _epochListed[e] = true;
                epochs.push(e);
            }
        } catch {}
    }

    function mintCard(uint256 actorSeed) external {
        address who = actors[actorSeed % actors.length];
        vm.prank(who);
        try core.mint() {
            if (who == actors[4]) nonHolderWrites += 1;
        } catch {}
    }

    function setShowName(uint256 actorSeed, bool v) external {
        vm.prank(actors[actorSeed % actors.length]);
        try core.setShowName(v) {} catch {}
    }

    function passTime(uint256 dt) external {
        dt = bound(dt, 5 minutes, 9 hours);
        vm.warp(block.timestamp + dt);
        _grow();
        _snapFinals();
    }

    /// @dev The feed operator moves a pair to a new phase: new round ids, old ones still readable.
    function switchPhase(uint8 f) external {
        f %= 3;
        if (phase[f] >= 4) return;
        phase[f] += 1;
        _n[f] = 0;
    }

    /// @dev Settle with feed rounds near the right ones: the right one, one or two before it, or
    ///      the one after it. Before and after a phase switch these are from different phases.
    function settle(uint256 epochSeed, uint8 f, uint8 dLock, uint8 dTarget) external {
        if (epochs.length == 0) return;
        uint32 e = epochs[epochSeed % epochs.length];
        f %= 3;
        uint256 lockAt = scorer.lockTime(e);
        uint80 rl = _near(f, lockAt, dLock);
        uint80 rt = _near(f, lockAt + scorer.horizon(), dTarget);
        (Scorer.Round memory before, bool wasFinal) = scorer.roundOf(e, f);
        try scorer.settle(e, f, rl, rt) {
            settles += 1;
            if (wasFinal) finalChanged += 1;
            if (before.firstSettledAt != 0) {
                challenges += 1;
                (Scorer.Round memory r,) = scorer.roundOf(e, f);
                bool notWorse = r.t0 >= before.t0 && r.t1 >= before.t1;
                bool closer = r.t0 > before.t0 || r.t1 > before.t1;
                if (!notWorse || !closer) challengeRegressed += 1;
                if (r.firstSettledAt != before.firstSettledAt) challengeRegressed += 1;
            }
        } catch {}
        _snapFinals();
    }

    function score(uint256 actorSeed, uint256 epochSeed) external {
        if (epochs.length == 0) return;
        address who = actors[actorSeed % actors.length];
        uint32 e = epochs[epochSeed % epochs.length];
        try scorer.score(who, e) {
            if (ghostScored[who][e]) doubleScores += 1;
            ghostScored[who][e] = true;
            ghostScoredCount[who] += 1;
        } catch {}
    }

    function scoreMany(uint256 epochSeed) external {
        if (epochs.length == 0) return;
        uint32 e = epochs[epochSeed % epochs.length];
        address[] memory list = new address[](actors.length * 2);
        bytes32[] memory statsBefore = new bytes32[](actors.length);
        for (uint256 i = 0; i < actors.length; i++) {
            list[i] = actors[i];
            list[i + actors.length] = actors[i]; // everyone twice
            statsBefore[i] = _statsHash(actors[i]);
        }
        scorer.scoreMany(list, e);
        for (uint256 i = 0; i < actors.length; i++) {
            address who = actors[i];
            bool nowScored = scorer.scored(who, e);
            if (ghostScored[who][e]) {
                if (_statsHash(who) != statsBefore[i]) doubleScores += 1;
            } else if (nowScored) {
                ghostScored[who][e] = true;
                ghostScoredCount[who] += 1;
            }
        }
    }

    // ---------------------------------------------------------------- helpers

    function _statsHash(address who) internal view returns (bytes32) {
        (uint32 a, uint32 b, uint32 c, int64 d) = scorer.statsOf(who);
        return keccak256(abi.encode(a, b, c, d));
    }

    function _grow() internal {
        for (uint256 f = 0; f < 3; f++) {
            while (_next[f] <= block.timestamp) {
                uint256 h = uint256(keccak256(abi.encode(f, _next[f])));
                int256 step = int256(h % 1_000) - 500;
                _price[f] += (_price[f] * step) / 100_000;
                if (_price[f] <= 0) _price[f] = 1;
                _n[f] += 1;
                uint80 id = uint80((phase[f] << 64) | _n[f]);
                feeds[f].set(id, _price[f], _next[f]);
                _ids[f].push(id);
                _ats[f].push(_next[f]);
                // 10 to 45 minutes between updates, so some reference times have no fresh price.
                _next[f] += 10 minutes + (h >> 32) % 35 minutes;
            }
        }
    }

    function _near(uint8 f, uint256 time, uint8 d) internal view returns (uint80) {
        uint256 n = _ats[f].length;
        if (n == 0) return 0;
        uint256 lo = 0;
        uint256 hi = n;
        while (lo < hi) {
            uint256 mid = (lo + hi) / 2;
            if (_ats[f][mid] <= time) lo = mid + 1;
            else hi = mid;
        }
        // lo - 1 is the latest update at or before `time` (if lo > 0).
        // Mostly the right one (d % 8 < 5); otherwise one or two before it, or the next one.
        int256 idx = int256(lo) - 1;
        uint8 k = d % 8;
        if (k == 5) idx -= 1;
        else if (k == 6) idx -= 2;
        else if (k == 7) idx += 1;
        if (idx < 0) idx = 0;
        if (uint256(idx) >= n) idx = int256(n) - 1;
        return _ids[f][uint256(idx)];
    }

    function _snapFinals() internal {
        for (uint256 i = 0; i < epochs.length; i++) {
            for (uint8 f = 0; f < 3; f++) {
                bytes32 key = keccak256(abi.encode(epochs[i], f));
                (Scorer.Round memory r, bool isFinal) = scorer.roundOf(epochs[i], f);
                if (!isFinal) continue;
                bytes32 hsh = keccak256(abi.encode(r));
                if (finalHash[key] == bytes32(0)) {
                    finalHash[key] = hsh;
                    finalKeys.push(key);
                } else if (finalHash[key] != hsh) {
                    finalChanged += 1;
                }
            }
        }
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract LeagueInvariantTest is Test {
    LeagueHandler h;
    LeagueCore core;
    Scorer scorer;
    MockAgentID aid;

    function setUp() public {
        vm.warp(20_000 * 1 days + 10 hours);
        aid = new MockAgentID();
        MockFeed[3] memory feeds = [new MockFeed(), new MockFeed(), new MockFeed()];
        CardArt art = new CardArt(address(new CardArtData()));
        core = new LeagueCore(address(aid), "Forecast League", "FCL", address(art));
        scorer = new Scorer(address(core), address(feeds[0]), address(feeds[1]), address(feeds[2]), 6 hours);
        h = new LeagueHandler(core, scorer, aid, feeds);
        targetContract(address(h));
    }

    /// Value 0: neither contract ever holds BNB.
    function invariant_leagueHoldsNoValue() public view {
        assertEq(address(core).balance, 0);
        assertEq(address(scorer).balance, 0);
    }

    /// One card per wallet, owned by that wallet, only for Agent ID holders.
    function invariant_oneCardPerWallet() public view {
        uint256 cards;
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            uint256 id = core.cardOf(a);
            if (id != 0) {
                cards += 1;
                assertEq(core.ownerOf(id), a);
                assertEq(core.balanceOf(a), 1);
            } else {
                assertEq(core.balanceOf(a), 0);
            }
        }
        assertEq(core.totalCards(), cards);
        assertEq(core.cardOf(h.actors(4)), 0);
        assertEq(h.nonHolderWrites(), 0);
    }

    /// One forecast per wallet per UTC day, and a recorded forecast is never edited.
    function invariant_oneForecastPerDayAndNoEdits() public view {
        assertEq(h.doubleSubmissions(), 0);
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            assertEq(core.submissionCount(a), h.ghostSubmissions(a));
        }
        for (uint256 i = 0; i < h.subCount(); i++) {
            (uint64[3] memory got, uint40 when) = core.submissionOf(h.subAgent(i), h.subEpoch(i));
            assertEq(keccak256(abi.encode(got, when)), h.subHash(i));
        }
    }

    /// A final Scorer round never changes; during the challenge window a replacement is only ever
    /// at least as close on both sides and closer on one.
    function invariant_finalScorerRoundsNeverChange() public view {
        assertEq(h.finalChanged(), 0);
        assertEq(h.challengeRegressed(), 0);
    }

    /// Scores count once per wallet per day and stay inside the formula's bounds.
    function invariant_scoresCountOnce() public view {
        assertEq(h.doubleScores(), 0);
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            (uint32 epochs_, uint32 forecasts, uint32 wins, int64 total) = scorer.statsOf(a);
            assertLe(epochs_, h.ghostScoredCount(a));
            assertLe(forecasts, uint256(h.ghostScoredCount(a)) * 3);
            assertLe(wins, forecasts);
            assertLe(total, int64(int256(uint256(forecasts))) * 100);
            assertGe(total, -int64(int256(uint256(forecasts))) * 100);
        }
    }
}

// =========================================================================================
// Stamps: one per UTC day, streak math
// =========================================================================================

contract StampsHandler is Test {
    Stamps public immutable stamps;
    address[] public actors; // actors[0..2] hold an Agent ID, actors[3] does not

    struct Model {
        uint32 stamps;
        uint32 streak;
        uint32 best;
        uint32 lastDay;
    }

    mapping(address => Model) public model;
    uint256 public doubleStamps;
    uint256 public nonHolderStamps;
    uint256 public minted;

    constructor(Stamps stamps_, MockBal registry) {
        stamps = stamps_;
        for (uint256 i = 0; i < 4; i++) {
            address a = address(uint160(0xC000 + i));
            actors.push(a);
            if (i < 3) registry.set(a, 1);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function stamp(uint256 actorSeed, uint8 kind) external {
        address who = actors[actorSeed % actors.length];
        uint32 day = uint32(block.timestamp / 1 days);
        bool ok;
        vm.prank(who);
        if (kind % 3 == 0) {
            try stamps.checkIn() {
                ok = true;
            } catch {}
        } else if (kind % 3 == 1) {
            try stamps.mint() {
                ok = true;
            } catch {}
        } else {
            try stamps.claim() {
                ok = true;
            } catch {}
        }
        if (!ok) return;
        minted += 1;
        if (who == actors[3]) nonHolderStamps += 1;
        Model storage md = model[who];
        if (md.stamps != 0 && md.lastDay == day) doubleStamps += 1;
        md.streak = (md.stamps != 0 && md.lastDay + 1 == day) ? md.streak + 1 : 1;
        if (md.streak > md.best) md.best = md.streak;
        md.stamps += 1;
        md.lastDay = day;
    }

    function passTime(uint256 dt) external {
        vm.warp(block.timestamp + bound(dt, 1 minutes, 60 hours));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract StampsInvariantTest is Test {
    StampsHandler h;
    Stamps stamps;

    function setUp() public {
        vm.warp(1_795_132_800 + 100);
        MockBal registry = new MockBal();
        stamps = new Stamps(address(registry));
        h = new StampsHandler(stamps, registry);
        targetContract(address(h));
    }

    function invariant_stampsHoldNoValue() public view {
        assertEq(address(stamps).balance, 0);
    }

    /// One stamp per wallet per UTC day; only Agent ID holders stamp.
    function invariant_oneStampPerUtcDay() public view {
        assertEq(h.doubleStamps(), 0);
        assertEq(h.nonHolderStamps(), 0);
        assertEq(stamps.totalSupply(), h.minted());
    }

    /// The record matches a plain model of the streak rules, including a streak reading 0 once a
    /// day has been missed.
    function invariant_streakMath() public view {
        uint32 today = uint32(block.timestamp / 1 days);
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            (uint32 mStamps, uint32 mStreak, uint32 mBest, uint32 mLast) = h.model(a);
            (uint32 n, uint32 streak, uint32 best, uint32 last) = stamps.recordOf(a);
            bool alive = mStamps != 0 && (mLast == today || mLast + 1 == today);
            assertEq(n, mStamps);
            assertEq(streak, alive ? mStreak : 0);
            assertEq(best, mBest);
            assertEq(last, mLast);
            assertEq(stamps.balanceOf(a), mStamps);
        }
    }
}

// =========================================================================================
// Passes: at most 2,000, one per wallet ever, Agent ID only, fixed mint window
// =========================================================================================

contract PassHandler is Test {
    FinalsPass public immutable pass; // EarlyPass and SeasonTwoPass have the same mint ABI
    uint256 public immutable preset;
    address[] public actors; // actors[0..24] hold an Agent ID, actors[25..29] do not
    uint256 public constant HOLDERS = 25;

    mapping(address => bool) public everMinted;
    uint256 public mints;
    uint256 public nonHolderMints;
    uint256 public mintsAfterClose;
    uint256 public secondMints;

    constructor(FinalsPass pass_, PassBal registry, uint256 preset_) {
        pass = pass_;
        preset = preset_;
        for (uint256 i = 0; i < 30; i++) {
            address a = address(uint160(0xD000 + i));
            actors.push(a);
            if (i < HOLDERS) registry.set(a, 1);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function mint(uint256 actorSeed, bool withQuantity) external {
        address who = actors[actorSeed % actors.length];
        bool ok;
        vm.prank(who);
        if (withQuantity) {
            try pass.mint(1) {
                ok = true;
            } catch {}
        } else {
            try pass.mint() {
                ok = true;
            } catch {}
        }
        if (!ok) return;
        mints += 1;
        if (actorSeed % actors.length >= HOLDERS) nonHolderMints += 1;
        if (block.timestamp >= pass.CLOSES_AT()) mintsAfterClose += 1;
        if (everMinted[who]) secondMints += 1;
        everMinted[who] = true;
    }

    /// Passes are ordinary ERC-721s and can move; moving one must not allow a second mint.
    function transfer(uint256 fromSeed, uint256 toSeed) external {
        address from = actors[fromSeed % actors.length];
        address to = actors[toSeed % actors.length];
        uint256 id = pass.mintedPass(from);
        if (id == 0) return;
        try pass.ownerOf(id) returns (address o) {
            if (o != from) return;
        } catch {
            return;
        }
        vm.prank(from);
        pass.transferFrom(from, to, id);
    }

    function passTime(uint256 dt) external {
        vm.warp(block.timestamp + bound(dt, 0, 2 days));
    }
}

abstract contract PassInvariants is Test {
    using stdStorage for StdStorage;

    PassHandler h;
    FinalsPass pass;
    PassBal registry;
    uint256 constant PRESET = 1985; // close to the cap, so the cap is reached in most runs

    function _deploy(address[] memory league) internal virtual returns (address);

    function setUp() public {
        vm.warp(1_795_694_400 + 10); // the Finals Pass opening time, so all three are open
        registry = new PassBal();
        address[] memory league = new address[](2);
        league[0] = address(new PassBal());
        league[1] = address(new PassBal());
        pass = FinalsPass(_deploy(league));
        stdstore.target(address(pass)).sig("totalSupply()").checked_write(PRESET);
        h = new PassHandler(pass, registry, PRESET);
        targetContract(address(h));
    }

    function invariant_passHoldsNoValue() public view {
        assertEq(address(pass).balance, 0);
    }

    /// Never more than 2,000.
    function invariant_supplyCap() public view {
        assertLe(pass.totalSupply(), pass.MAX_SUPPLY());
        assertEq(pass.totalSupply(), PRESET + h.mints());
    }

    /// One pass per wallet ever (even after moving it away), only Agent ID holders, only inside
    /// the fixed mint window.
    function invariant_onePerWalletHoldersOnlyInsideWindow() public view {
        assertEq(h.secondMints(), 0);
        assertEq(h.nonHolderMints(), 0);
        assertEq(h.mintsAfterClose(), 0);
        uint256 total = pass.totalSupply();
        uint256 held;
        for (uint256 i = 0; i < h.actorCount(); i++) {
            address a = h.actors(i);
            uint256 id = pass.mintedPass(a);
            if (id != 0) {
                assertGt(id, PRESET);
                assertLe(id, total);
            }
            held += pass.balanceOf(a);
        }
        assertEq(held, h.mints());
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract FinalsPassInvariantTest is PassInvariants {
    function _deploy(address[] memory league) internal override returns (address) {
        return address(new FinalsPass(address(registry), league));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract EarlyPassInvariantTest is PassInvariants {
    function _deploy(address[] memory league) internal override returns (address) {
        return address(new EarlyPass(address(registry), league));
    }
}

/// forge-config: default.invariant.runs = 256
/// forge-config: default.invariant.depth = 150
contract SeasonTwoPassInvariantTest is PassInvariants {
    function _deploy(address[] memory league) internal override returns (address) {
        return address(new SeasonTwoPass(address(registry), league));
    }
}
