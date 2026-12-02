// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, stdStorage, StdStorage} from "forge-std/Test.sol";

import {Blitz} from "../src/Blitz.sol";
import {Rounds} from "../src/Rounds.sol";
import {LeagueCore} from "../src/LeagueCore.sol";
import {Scorer} from "../src/Scorer.sol";
import {Squads} from "../src/Squads.sol";
import {Stamps} from "../src/Stamps.sol";
import {Houses} from "../src/Houses.sol";
import {Badges} from "../src/Badges.sol";
import {Honors} from "../src/Honors.sol";
import {CardArt} from "../src/CardArt.sol";
import {CardArtData} from "../src/CardArtData.sol";
import {EarlyPass} from "../src/EarlyPass.sol";
import {FinalsPass} from "../src/FinalsPass.sol";
import {SeasonTwoPass} from "../src/SeasonTwoPass.sol";

// The same mocks the unit tests use.
import {MockRegistry} from "./Squads.t.sol";
import {BlitzFeedMock} from "./Blitz.t.sol";
import {MockFeed} from "./League.t.sol";
import {MockBal, MockMarket} from "./Extras.t.sol";
import {MockCount} from "./Badges.t.sol";

/// @notice Property-based (fuzz) tests for the security rules listed in docs/invariants.md.
///         Every contract is deployed the way it is on BNB Chain (same constructor wiring), with
///         the unit-test mocks standing in for the Agent ID registry and the Chainlink feeds.
///         Nothing here changes the contracts in src/; it only checks them.
contract SecurityFuzzTest is Test {
    using stdStorage for StdStorage;

    // 30 November 2026, 00:53:20 UTC: every pass is open, the SEASON ONE honor is still mintable.
    uint256 constant T = 1_796_000_000;

    MockRegistry registry;
    BlitzFeedMock marketFeed;
    MockFeed fBtc;
    MockFeed fEth;
    MockFeed fBnb;
    MockBal cardBal;
    MockMarket hm0;
    MockMarket hm1;
    MockCount bm0;

    CardArtData artData;
    CardArt art;
    LeagueCore core;
    Scorer scorer;
    Squads squads;
    Blitz blitz;
    Rounds hourly;
    Rounds daily;
    Stamps stamps;
    Houses houses;
    Badges badges;
    Honors honors;
    EarlyPass early;
    FinalsPass finals;
    SeasonTwoPass s2;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    bytes4 constant NON_TRANSFERABLE = bytes4(keccak256("NonTransferable()"));
    bytes4 constant NOT_HOLDER = bytes4(keccak256("NotAgentIdHolder()"));

    function setUp() public {
        vm.warp(T);
        registry = new MockRegistry();
        marketFeed = new BlitzFeedMock();
        fBtc = new MockFeed();
        fEth = new MockFeed();
        fBnb = new MockFeed();
        cardBal = new MockBal();
        hm0 = new MockMarket();
        hm1 = new MockMarket();
        bm0 = new MockCount();

        artData = new CardArtData();
        art = new CardArt(address(artData));
        core = new LeagueCore(address(registry), "Forecast League", "FCL", address(art));
        scorer = new Scorer(address(core), address(fBtc), address(fEth), address(fBnb), 6 hours);
        squads = new Squads(address(registry));
        blitz = new Blitz(address(registry), address(marketFeed), address(squads));
        hourly = new Rounds(address(registry), address(marketFeed), address(squads), 1 hours);
        daily = new Rounds(address(registry), address(marketFeed), address(squads), 1 days);
        stamps = new Stamps(address(registry));
        houses = new Houses(address(registry), address(hm0), address(hm1), address(0));
        badges = new Badges(address(registry), address(bm0), address(0), address(0));
        honors = new Honors(address(registry), address(cardBal), address(hm0), address(hm1), address(0));

        // The token contracts the passes count for their tier, as on chain.
        address[] memory league = new address[](8);
        league[0] = address(blitz);
        league[1] = address(hourly);
        league[2] = address(daily);
        league[3] = address(core);
        league[4] = address(stamps);
        league[5] = address(houses);
        league[6] = address(badges);
        league[7] = address(honors);
        early = new EarlyPass(address(registry), league);
        finals = new FinalsPass(address(registry), league);
        s2 = new SeasonTwoPass(address(registry), league);

        registry.give(alice, "alice");
        registry.give(bob, "bob");
        vm.deal(alice, 100 ether);
        vm.deal(address(this), 100 ether);
    }

    /// @dev Every contract this project deployed (19 on chain: Blitz x3 and Rounds x4 share code).
    function _all() internal view returns (address[] memory a) {
        a = new address[](15);
        a[0] = address(blitz);
        a[1] = address(hourly);
        a[2] = address(daily);
        a[3] = address(core);
        a[4] = address(scorer);
        a[5] = address(squads);
        a[6] = address(stamps);
        a[7] = address(houses);
        a[8] = address(badges);
        a[9] = address(honors);
        a[10] = address(art);
        a[11] = address(artData);
        a[12] = address(early);
        a[13] = address(finals);
        a[14] = address(s2);
    }

    function _soulbound() internal view returns (address[] memory a) {
        a = new address[](8);
        a[0] = address(blitz);
        a[1] = address(hourly);
        a[2] = address(daily);
        a[3] = address(core);
        a[4] = address(stamps);
        a[5] = address(houses);
        a[6] = address(badges);
        a[7] = address(honors);
    }

    // =====================================================================================
    // Rule: value 0. No function accepts BNB, and no contract can ever hold any.
    // =====================================================================================

    /// @notice Any call data at all, sent with any non-zero value, to any contract, reverts.
    function testFuzz_noCallAcceptsValue(uint256 which, bytes calldata data, uint256 value) public {
        address[] memory all = _all();
        address target = all[which % all.length];
        value = bound(value, 1, 100 ether);
        vm.prank(alice);
        (bool ok,) = target.call{value: value}(data);
        assertFalse(ok, "a call with value succeeded");
        assertEq(target.balance, 0);
    }

    /// @notice A plain transfer (no call data) is refused by every contract: no receive, no fallback.
    function test_plainTransferIsRefusedEverywhere() public {
        address[] memory all = _all();
        for (uint256 i = 0; i < all.length; i++) {
            (bool ok,) = all[i].call{value: 1}("");
            assertFalse(ok, "plain transfer accepted");
            assertEq(all[i].balance, 0);
        }
    }

    /// @notice Every state-changing call, at a moment when it would succeed with value 0, reverts
    ///         when it carries value. This rules out a payable function hiding behind a revert for
    ///         some other reason.
    function test_everyWriteThatWouldSucceedRejectsValue() public {
        // Give alice what the calls need: tickets for a badge, a card for an honor, a squad target.
        bm0.set(alice, 3);
        cardBal.set(alice, 1);
        _feedHistory(T - 4 days, T, 6_000_000_000_000, 1);
        _writeIs(address(blitz), abi.encodeCall(Blitz.up, ()));
        _writeIs(address(hourly), abi.encodeCall(Rounds.down, ()));
        _writeIs(address(daily), abi.encodeCall(Rounds.mint, ()));
        _writeIs(address(core), abi.encodeCall(LeagueCore.mint, ()));
        _writeIs(
            address(core), abi.encodeCall(LeagueCore.submit, (_p(6_050_000_000_000, 0, 0), true, core.currentEpoch()))
        );
        _writeIs(address(stamps), abi.encodeCall(Stamps.checkIn, ()));
        _writeIs(address(houses), abi.encodeCall(Houses.join, ()));
        _writeIs(address(badges), abi.encodeCall(Badges.claim, ()));
        _writeIs(address(honors), abi.encodeCall(Honors.claim, ()));
        _writeIs(address(squads), abi.encodeCall(Squads.createSquad, ()));
        _writeIs(address(early), abi.encodeWithSignature("mint()"));
        _writeIs(address(finals), abi.encodeWithSignature("mint(uint256)", 1));
        _writeIs(address(s2), abi.encodeWithSignature("mint()"));

        // Writes that need time to pass: settlement and claims. Alice's hourly ticket is above.
        uint32 r = hourly.currentRound();
        vm.warp(hourly.targetTime(r) + 1);
        _feedHistory(T, block.timestamp, 6_000_000_000_000, 1);
        _writeIs(address(hourly), abi.encodeCall(Rounds.settle, (r)));
        _writeIs(address(hourly), abi.encodeCall(Rounds.claim, ()));
        vm.prank(alice);
        hourly.up(); // a ticket in a later round, for claimFor
        vm.warp(hourly.targetTime(hourly.currentRound()) + 1);
        _feedHistory(T, block.timestamp, 6_000_000_000_000, 1);
        _writeIs(address(hourly), abi.encodeCall(Rounds.claimFor, (alice)));

        // Scorer: settle one pair, then score it once final.
        uint32 e = uint32(T / 1 days);
        uint256 lockAt = scorer.lockTime(e);
        fBtc.set(1, 6_000_000_000_000, lockAt - 60);
        fBtc.set(2, 6_100_000_000_000, lockAt + 6 hours - 60);
        vm.warp(lockAt + 6 hours + 1);
        _writeIs(address(scorer), abi.encodeCall(Scorer.settle, (e, 0, 1, 2)));
        vm.warp(block.timestamp + 31 minutes);
        _writeIs(address(scorer), abi.encodeCall(Scorer.score, (alice, e)));

        address[] memory all = _all();
        for (uint256 i = 0; i < all.length; i++) {
            assertEq(all[i].balance, 0);
        }
    }

    /// @dev Checks that `data` sent by alice with value reverts, and that the same call with
    ///      value 0 then succeeds (so the revert came from the value).
    function _writeIs(address target, bytes memory data) internal {
        uint256 snap = vm.snapshotState();
        vm.prank(alice);
        (bool okWithValue,) = target.call{value: 1 wei}(data);
        assertFalse(okWithValue, "write accepted value");
        vm.revertToState(snap);
        vm.prank(alice);
        (bool ok, bytes memory ret) = target.call(data);
        if (!ok) {
            emit log_named_bytes("unexpected revert", ret);
            fail();
        }
    }

    function _feedHistory(uint256 from, uint256 to, int256 price, int256 step) internal {
        uint256 last = marketFeed.count() == 0 ? 0 : _lastFeedAt();
        for (uint256 t = from; t <= to; t += 10 minutes) {
            if (t <= last) continue;
            marketFeed.push(t, price);
            price += step;
        }
    }

    function _lastFeedAt() internal view returns (uint256 at) {
        (,,, at,) = marketFeed.latestRoundData();
    }

    // =====================================================================================
    // Rule: no owner, no proxy, nothing can change the code.
    // =====================================================================================

    /// @notice No deployed contract contains DELEGATECALL, CALLCODE or SELFDESTRUCT, so no
    ///         contract can run someone else's code in its own storage, be pointed at new logic,
    ///         or be removed. CREATE and CREATE2 are absent too: nothing deploys anything.
    function test_noDelegatecallSelfdestructOrCreateInAnyBytecode() public {
        address[] memory all = _all();
        for (uint256 i = 0; i < all.length; i++) {
            (bool bad, uint8 op, uint256 at) = _scan(all[i].code);
            if (bad) {
                emit log_named_address("contract", all[i]);
                emit log_named_uint("opcode", op);
                emit log_named_uint("offset", at);
            }
            assertFalse(bad, "forbidden opcode in runtime code");
        }
    }

    /// @notice The scanner itself works: it finds DELEGATECALL in a small compiled probe and
    ///         SELFDESTRUCT in raw bytecode, and it does not mistake PUSH data for an opcode.
    function test_scannerFindsForbiddenOpcodesInProbes() public {
        (bool bad, uint8 op,) = _scan(address(new DelegateProbe()).code);
        assertTrue(bad);
        assertEq(op, 0xf4);
        (bad, op,) = _scan(hex"33ff"); // CALLER SELFDESTRUCT
        assertTrue(bad);
        assertEq(op, 0xff);
        (bad,,) = _scan(hex"60ff60f400"); // PUSH1 0xff PUSH1 0xf4 STOP
        assertFalse(bad);
    }

    /// @notice Every contract that has an `owner()` reports the zero address.
    function test_ownerIsZeroEverywhere() public view {
        address[] memory all = _all();
        for (uint256 i = 0; i < all.length; i++) {
            (bool ok, bytes memory ret) = all[i].staticcall(abi.encodeWithSignature("owner()"));
            if (ok) assertEq(abi.decode(ret, (address)), address(0));
        }
    }

    /// @notice An ERC-1967 proxy keeps its logic address in a fixed slot. None of these
    ///         contracts writes there, and there is no upgrade function to call.
    function test_noProxySlotAndNoUpgradeFunction() public {
        bytes32 implSlot = bytes32(uint256(keccak256("eip1967.proxy.implementation")) - 1);
        bytes32 adminSlot = bytes32(uint256(keccak256("eip1967.proxy.admin")) - 1);
        address[] memory all = _all();
        for (uint256 i = 0; i < all.length; i++) {
            assertEq(vm.load(all[i], implSlot), bytes32(0));
            assertEq(vm.load(all[i], adminSlot), bytes32(0));
            bytes[4] memory calls = [
                abi.encodeWithSignature("upgradeTo(address)", address(this)),
                abi.encodeWithSignature("upgradeToAndCall(address,bytes)", address(this), ""),
                abi.encodeWithSignature("transferOwnership(address)", address(this)),
                abi.encodeWithSignature("renounceOwnership()")
            ];
            for (uint256 j = 0; j < calls.length; j++) {
                (bool ok,) = all[i].call(calls[j]);
                assertFalse(ok, "admin-like function exists");
            }
        }
    }

    /// @dev Walks the runtime code opcode by opcode (skipping PUSH data and the CBOR metadata at
    ///      the end) and reports the first DELEGATECALL, CALLCODE, SELFDESTRUCT, CREATE or CREATE2.
    function _scan(bytes memory code) internal pure returns (bool bad, uint8 op, uint256 at) {
        uint256 n = code.length;
        if (n >= 2) {
            uint256 meta = (uint256(uint8(code[n - 2])) << 8) | uint256(uint8(code[n - 1]));
            if (meta + 2 <= n) n -= meta + 2;
        }
        for (uint256 i = 0; i < n; i++) {
            uint8 c = uint8(code[i]);
            if (c >= 0x60 && c <= 0x7f) {
                i += c - 0x5f; // skip PUSH1..PUSH32 data
                continue;
            }
            if (c == 0xf4 || c == 0xf2 || c == 0xff || c == 0xf0 || c == 0xf5) return (true, c, i);
            // 0xfe (INVALID) ends the reachable code; Solidity puts nothing executable after it
            // in the runtime object except data, which is not run.
        }
        return (false, 0, 0);
    }

    // =====================================================================================
    // Rule: only Agent ID holders can mint anything.
    // =====================================================================================

    function testFuzz_onlyAgentIdHoldersCanMint(address who) public {
        vm.assume(registry.balanceOf(who) == 0);
        bm0.set(who, 100); // enough tickets for a badge, if the gate were missing
        cardBal.set(who, 1); // a card, for the CARD HOLDER honor, if the gate were missing
        vm.startPrank(who);
        _expectGate(address(blitz), abi.encodeCall(Blitz.up, ()));
        _expectGate(address(blitz), abi.encodeCall(Blitz.down, ()));
        _expectGate(address(blitz), abi.encodeCall(Blitz.mint, ()));
        _expectGate(address(hourly), abi.encodeCall(Rounds.up, ()));
        _expectGate(address(hourly), abi.encodeCall(Rounds.down, ()));
        _expectGate(address(daily), abi.encodeCall(Rounds.mint, ()));
        _expectGate(address(core), abi.encodeCall(LeagueCore.mint, ()));
        _expectGate(address(core), abi.encodeCall(LeagueCore.submit, (_p(1, 1, 1), false, core.currentEpoch())));
        _expectGate(address(stamps), abi.encodeCall(Stamps.checkIn, ()));
        _expectGate(address(stamps), abi.encodeCall(Stamps.mint, ()));
        _expectGate(address(stamps), abi.encodeCall(Stamps.claim, ()));
        _expectGate(address(houses), abi.encodeCall(Houses.join, ()));
        _expectGate(address(houses), abi.encodeCall(Houses.mint, ()));
        _expectGate(address(houses), abi.encodeCall(Houses.claim, ()));
        _expectGate(address(badges), abi.encodeCall(Badges.claim, ()));
        _expectGate(address(badges), abi.encodeCall(Badges.mint, ()));
        _expectGate(address(honors), abi.encodeCall(Honors.claim, ()));
        _expectGate(address(honors), abi.encodeCall(Honors.mint, ()));
        _expectGate(address(squads), abi.encodeCall(Squads.createSquad, ()));
        _expectGate(address(squads), abi.encodeCall(Squads.joinSquad, ("alice")));
        _expectGate(address(early), abi.encodeWithSignature("mint()"));
        _expectGate(address(early), abi.encodeWithSignature("mint(uint256)", 1));
        _expectGate(address(finals), abi.encodeWithSignature("mint()"));
        _expectGate(address(finals), abi.encodeWithSignature("mint(uint256)", 1));
        _expectGate(address(s2), abi.encodeWithSignature("mint()"));
        _expectGate(address(s2), abi.encodeWithSignature("mint(uint256)", 1));
        vm.stopPrank();

        address[] memory sb = _soulbound();
        for (uint256 i = 0; i < sb.length; i++) {
            (, bytes memory ret) = sb[i].staticcall(abi.encodeWithSignature("totalSupply()"));
            assertEq(abi.decode(ret, (uint256)), 0);
        }
        assertEq(early.totalSupply() + finals.totalSupply() + s2.totalSupply(), 0);
        assertEq(squads.totalSquads(), 0);
    }

    function _expectGate(address target, bytes memory data) internal {
        (bool ok, bytes memory ret) = target.call(data);
        assertFalse(ok, "non-holder call succeeded");
        assertEq(bytes4(ret), NOT_HOLDER, "reverted for another reason");
    }

    // =====================================================================================
    // Rule: tickets, cards, stamps, house cards, badges and honors are soulbound.
    // =====================================================================================

    function testFuzz_soulboundTokensNeverMove(
        address from,
        address to,
        address operator,
        uint256 id,
        bytes calldata data
    ) public {
        // Mint one token of every soulbound kind to alice.
        bm0.set(alice, 3);
        vm.startPrank(alice);
        blitz.up();
        hourly.down();
        daily.mint();
        core.mint();
        stamps.checkIn();
        houses.join();
        badges.claim();
        honors.claim();
        vm.stopPrank();

        address[] memory sb = _soulbound();
        for (uint256 i = 0; i < sb.length; i++) {
            address c = sb[i];
            // Every transfer and approval entry point reverts, for the holder and for anyone else.
            address[2] memory callers = [alice, from];
            for (uint256 k = 0; k < 2; k++) {
                vm.startPrank(callers[k]);
                _expectNonTransferable(
                    c, abi.encodeWithSignature("transferFrom(address,address,uint256)", alice, to, 1)
                );
                _expectNonTransferable(
                    c, abi.encodeWithSignature("transferFrom(address,address,uint256)", from, to, id)
                );
                _expectNonTransferable(
                    c, abi.encodeWithSignature("safeTransferFrom(address,address,uint256)", alice, to, 1)
                );
                _expectNonTransferable(
                    c, abi.encodeWithSignature("safeTransferFrom(address,address,uint256,bytes)", alice, to, 1, data)
                );
                _expectNonTransferable(c, abi.encodeWithSignature("approve(address,uint256)", operator, 1));
                _expectNonTransferable(c, abi.encodeWithSignature("setApprovalForAll(address,bool)", operator, true));
                vm.stopPrank();
            }
            (, bytes memory ownerRet) = c.staticcall(abi.encodeWithSignature("ownerOf(uint256)", 1));
            assertEq(abi.decode(ownerRet, (address)), alice);
            (, bytes memory lockedRet) = c.staticcall(abi.encodeWithSignature("locked(uint256)", 1));
            assertTrue(abi.decode(lockedRet, (bool)));
            (, bytes memory apprRet) = c.staticcall(abi.encodeWithSignature("getApproved(uint256)", 1));
            assertEq(abi.decode(apprRet, (address)), address(0));
            (, bytes memory allRet) =
                c.staticcall(abi.encodeWithSignature("isApprovedForAll(address,address)", alice, operator));
            assertFalse(abi.decode(allRet, (bool)));
        }
    }

    function _expectNonTransferable(address target, bytes memory data) internal {
        (bool ok, bytes memory ret) = target.call(data);
        assertFalse(ok, "transfer or approval succeeded");
        assertEq(bytes4(ret), NON_TRANSFERABLE);
    }

    // =====================================================================================
    // Rule: one ticket per wallet per round, in every market.
    // =====================================================================================

    function testFuzz_oneTicketPerWalletPerRound(uint8 market, uint8 first, uint8 second, uint256 at1, uint256 at2)
        public
    {
        address m = market % 3 == 0 ? address(blitz) : market % 3 == 1 ? address(hourly) : address(daily);
        uint256 len = Rounds(m).ROUND();
        uint256 start = (block.timestamp / len + 1) * len; // the next round boundary
        at1 = bound(at1, 0, len - 1);
        at2 = bound(at2, at1, len - 1);

        vm.warp(start + at1);
        uint32 r = Rounds(m).currentRound();
        _pick(m, first);
        vm.warp(start + at2);
        assertEq(Rounds(m).currentRound(), r);
        for (uint8 k = 0; k < 3; k++) {
            vm.prank(alice);
            (bool ok, bytes memory ret) = m.call(_pickData(uint8((uint256(k) + second) % 3)));
            assertFalse(ok, "second ticket in a round");
            assertEq(bytes4(ret), Rounds.AlreadyPicked.selector);
        }
        assertEq(Rounds(m).roundMinted(r), 1);
        assertEq(Rounds(m).balanceOf(alice), 1);

        // The next round is a new round: exactly one more ticket.
        vm.warp(start + len);
        _pick(m, second);
        assertEq(Rounds(m).balanceOf(alice), 2);
    }

    function _pickData(uint8 kind) internal pure returns (bytes memory) {
        kind %= 3;
        return kind == 0
            ? abi.encodeWithSignature("up()")
            : kind == 1 ? abi.encodeWithSignature("down()") : abi.encodeWithSignature("mint()");
    }

    function _pick(address m, uint8 kind) internal {
        vm.prank(alice);
        (bool ok,) = m.call(_pickData(kind));
        assertTrue(ok);
    }

    // =====================================================================================
    // Rule: one forecast per UTC day, one card per wallet; a forecast cannot be edited.
    // =====================================================================================

    function testFuzz_oneForecastPerUtcDay(uint64[3] memory a, uint64[3] memory b, uint256 t1, uint256 t2) public {
        vm.assume(a[0] != 0 || a[1] != 0 || a[2] != 0);
        vm.assume(b[0] != 0 || b[1] != 0 || b[2] != 0);
        uint256 dayStart = (block.timestamp / 1 days + 1) * 1 days;
        t1 = bound(t1, 0, 1 days - 1);
        t2 = bound(t2, t1, 1 days - 1);
        vm.warp(dayStart + t1);
        uint32 e = core.currentEpoch();
        vm.prank(alice);
        core.submit(a, false, e);
        vm.warp(dayStart + t2);
        vm.prank(alice);
        vm.expectRevert(LeagueCore.AlreadySubmitted.selector);
        core.submit(b, true, e);
        (uint64[3] memory got, uint40 at) = core.submissionOf(alice, e);
        assertEq(got[0], a[0]);
        assertEq(got[1], a[1]);
        assertEq(got[2], a[2]);
        assertEq(at, dayStart + t1);
        assertEq(core.submissionCount(alice), 1);
        assertEq(core.totalCards(), 1);
        vm.prank(alice);
        vm.expectRevert(LeagueCore.AlreadyHasCard.selector);
        core.mint();
    }

    // =====================================================================================
    // Rule: one stamp per UTC day; the streak follows consecutive days exactly.
    // =====================================================================================

    function testFuzz_oneStampPerUtcDay(uint256 t1, uint256 t2) public {
        uint256 dayStart = (block.timestamp / 1 days + 1) * 1 days;
        t1 = bound(t1, 0, 1 days - 1);
        t2 = bound(t2, t1, 1 days - 1);
        vm.warp(dayStart + t1);
        vm.prank(alice);
        stamps.checkIn();
        vm.warp(dayStart + t2);
        vm.startPrank(alice);
        vm.expectRevert(Stamps.AlreadyStamped.selector);
        stamps.checkIn();
        vm.expectRevert(Stamps.AlreadyStamped.selector);
        stamps.mint();
        vm.expectRevert(Stamps.AlreadyStamped.selector);
        stamps.claim();
        vm.stopPrank();
        assertEq(stamps.dayMinted(uint32(dayStart / 1 days)), 1);
        // The first second of the next UTC day is a new day.
        vm.warp(dayStart + 1 days);
        vm.prank(alice);
        stamps.checkIn();
        assertEq(stamps.balanceOf(alice), 2);
    }

    /// @notice Gaps of 0 (same day), 1 (next day) or more days between check-ins. The streak,
    ///         best streak, count and last day must match a plain model of the rules.
    function testFuzz_streakMath(uint8[24] memory gaps, uint32[24] memory secondsIntoDay) public {
        uint256 day = block.timestamp / 1 days + 1;
        uint256 prevT;
        uint32 mStamps;
        uint32 mStreak;
        uint32 mBest;
        uint32 mLast;
        for (uint256 i = 0; i < gaps.length; i++) {
            uint256 g = i == 0 ? 0 : uint256(gaps[i]) % 4; // 0 same day, 1 next day, 2-3 a missed day
            day += g;
            uint256 t = day * 1 days + bound(secondsIntoDay[i], 0, 1 days - 1);
            if (t < prevT) t = prevT; // time only moves forward
            prevT = t;
            vm.warp(t);
            if (i > 0 && g == 0) {
                vm.prank(alice);
                vm.expectRevert(Stamps.AlreadyStamped.selector);
                stamps.checkIn();
                continue;
            }
            vm.prank(alice);
            stamps.checkIn();
            uint32 d = uint32(day);
            mStreak = (mStamps != 0 && mLast + 1 == d) ? mStreak + 1 : 1;
            if (mStreak > mBest) mBest = mStreak;
            mStamps += 1;
            mLast = d;
            (address holder, uint32 sDay, uint32 sStreak) = stamps.stamp(stamps.totalSupply());
            assertEq(holder, alice);
            assertEq(sDay, d);
            assertEq(sStreak, mStreak);
        }
        (uint32 n, uint32 streak, uint32 best, uint32 last) = stamps.recordOf(alice);
        assertEq(n, mStamps);
        assertEq(streak, mStreak); // alive: last stamp was today
        assertEq(best, mBest);
        assertEq(last, mLast);
        // Tomorrow the streak is still alive, the day after it reads 0.
        vm.warp((uint256(mLast) + 1) * 1 days);
        (, streak,,) = stamps.recordOf(alice);
        assertEq(streak, mStreak);
        vm.warp((uint256(mLast) + 2) * 1 days);
        (, streak, best,) = stamps.recordOf(alice);
        assertEq(streak, 0);
        assertEq(best, mBest);
    }

    // =====================================================================================
    // Rule: passes: at most 2,000 each, one per wallet ever, Agent ID only.
    // =====================================================================================

    function testFuzz_passSupplyNeverExceedsCap(uint8 which, uint256 preset, uint8 wallets) public {
        FinalsPass pass =
            which % 3 == 0 ? FinalsPass(address(early)) : which % 3 == 1 ? finals : FinalsPass(address(s2));
        preset = bound(preset, 1900, 2000);
        stdstore.target(address(pass)).sig("totalSupply()").checked_write(preset);
        uint256 ok;
        for (uint256 i = 0; i < wallets; i++) {
            address w = address(uint160(0x10000 + i));
            registry.give(w, "w");
            vm.prank(w);
            try pass.mint() {
                ok += 1;
            } catch (bytes memory err) {
                assertEq(bytes4(err), FinalsPass.SoldOut.selector);
                assertEq(pass.totalSupply(), 2000);
            }
            assertLe(pass.totalSupply(), 2000);
        }
        uint256 room = 2000 - preset;
        assertEq(ok, wallets < room ? wallets : room);
        assertEq(pass.totalSupply(), preset + ok);
        assertEq(pass.maxSupply(), 2000);
    }

    function testFuzz_passOncePerWalletEvenAfterTransfer(uint8 which, address to) public {
        vm.assume(to != address(0) && to != alice && to.code.length == 0);
        FinalsPass pass =
            which % 3 == 0 ? FinalsPass(address(early)) : which % 3 == 1 ? finals : FinalsPass(address(s2));
        vm.startPrank(alice);
        pass.mint();
        pass.transferFrom(alice, to, 1);
        vm.expectRevert(FinalsPass.AlreadyMinted.selector);
        pass.mint();
        vm.expectRevert(FinalsPass.AlreadyMinted.selector);
        pass.mint(1);
        vm.stopPrank();
        assertEq(pass.totalSupply(), 1);
        assertEq(pass.mintedPass(alice), 1);
    }

    function testFuzz_passMintWindowIsFixed(uint8 which, uint256 t) public {
        FinalsPass pass =
            which % 3 == 0 ? FinalsPass(address(early)) : which % 3 == 1 ? finals : FinalsPass(address(s2));
        t = bound(t, pass.CLOSES_AT(), pass.CLOSES_AT() + 3650 days);
        vm.warp(t);
        vm.prank(alice);
        vm.expectRevert(FinalsPass.Closed.selector);
        pass.mint();
        if (which % 3 == 1) {
            vm.warp(bound(t, 0, finals.OPENS_AT() - 1));
            vm.prank(alice);
            vm.expectRevert(FinalsPass.NotOpenYet.selector);
            finals.mint();
        }
    }

    // =====================================================================================
    // Rule: claims cannot double-count (badges, honors, houses).
    // =====================================================================================

    /// @notice Whatever the order of ticket counts and claims, a wallet holds exactly one badge per
    ///         tier it reached, never more than three, and each claim mints at most one.
    function testFuzz_badgesMatchTiersReached(uint8[8] memory adds, bool[8] memory claims) public {
        uint256 tickets;
        for (uint256 i = 0; i < 8; i++) {
            tickets += uint256(adds[i]) % 12; // tickets only grow: they cannot be transferred away
            bm0.set(alice, tickets);
            uint256 before = badges.balanceOf(alice);
            if (claims[i]) {
                vm.prank(alice);
                try badges.claim() {
                    assertEq(badges.balanceOf(alice), before + 1);
                } catch (bytes memory err) {
                    assertEq(bytes4(err), Badges.NothingToClaim.selector);
                }
            }
            uint8 held = badges.tierOf(alice);
            assertEq(badges.balanceOf(alice), held);
            assertLe(held, 3);
            uint256 reached = tickets >= 30 ? 3 : tickets >= 10 ? 2 : tickets >= 3 ? 1 : 0;
            assertLe(held, reached);
        }
        // Claiming until it stops ends exactly at the tier reached.
        for (uint256 i = 0; i < 4; i++) {
            vm.prank(alice);
            try badges.claim() {} catch {}
        }
        uint256 finalReached = tickets >= 30 ? 3 : tickets >= 10 ? 2 : tickets >= 3 ? 1 : 0;
        assertEq(badges.tierOf(alice), finalReached);
        assertEq(badges.totalSupply(), finalReached);
    }

    function testFuzz_honorsAtMostOneOfEachKind(uint32 wins, uint32 best, bool hasCard, uint8 calls, uint256 t) public {
        hm0.set(alice, wins % 10, 0, best % 8);
        if (hasCard) cardBal.set(alice, 1);
        vm.warp(bound(t, T, honors.SEASON_END() + 10 days));
        for (uint256 i = 0; i < (calls % 5) + 1; i++) {
            vm.prank(alice);
            try honors.claim() {}
            catch (bytes memory err) {
                assertEq(bytes4(err), bytes4(keccak256("NothingToClaim()")));
            }
        }
        uint256 held;
        for (uint8 k = 0; k < honors.KINDS(); k++) {
            uint256 id = honors.honorOf(alice, k);
            if (id != 0) {
                held += 1;
                assertEq(honors.kindOf(id), k);
                assertEq(honors.ownerOf(id), alice);
                assertEq(honors.kindMinted(k), 1);
            } else {
                assertEq(honors.kindMinted(k), 0);
            }
        }
        assertEq(honors.balanceOf(alice), held);
        assertEq(honors.totalSupply(), held);
        assertLe(held, 6);
    }

    function testFuzz_oneHouseCardPerWallet(address who, uint8 calls) public {
        vm.assume(who != address(0));
        registry.give(who, "x");
        vm.prank(who);
        houses.join();
        for (uint256 i = 0; i < calls % 4; i++) {
            vm.prank(who);
            vm.expectRevert(Houses.AlreadyJoined.selector);
            houses.mint();
        }
        assertEq(houses.balanceOf(who), 1);
        assertEq(houses.totalSupply(), 1);
        uint8 h = houses.houseOf(who);
        assertEq(houses.members(h), 1);
        assertEq(houses.memberAt(h, 0), who);
    }

    // =====================================================================================
    // Rule: a final Scorer round never changes; before that, only closer feed rounds win.
    // =====================================================================================

    function testFuzz_scorerFinalRoundNeverChanges(uint80 lockRound, uint80 targetRound, uint256 later) public {
        uint32 e = uint32(T / 1 days);
        uint256 lockAt = scorer.lockTime(e);
        uint256 targetAt = lockAt + 6 hours;
        // An old series ends just before lock time; a new series has closer rounds.
        fBtc.set(40, 6_000_000_000_000, lockAt - 25 minutes);
        fBtc.set(45, 6_050_000_000_000, targetAt - 25 minutes);
        fBtc.set(11, 6_010_000_000_000, lockAt - 60);
        fBtc.set(21, 6_060_000_000_000, targetAt - 60);
        vm.warp(targetAt + 1);
        scorer.settle(e, 0, 40, 45);
        (Scorer.Round memory first,) = scorer.roundOf(e, 0);

        // During the challenge window, any successful call moves both times forward or keeps them.
        uint256 snap = vm.snapshotState();
        try scorer.settle(e, 0, lockRound, targetRound) {
            (Scorer.Round memory r,) = scorer.roundOf(e, 0);
            assertGe(r.t0, first.t0);
            assertGe(r.t1, first.t1);
            assertTrue(r.t0 > first.t0 || r.t1 > first.t1);
        } catch {}
        vm.revertToState(snap);

        scorer.settle(e, 0, 11, 21);
        (Scorer.Round memory fixedRound,) = scorer.roundOf(e, 0);

        vm.warp(uint256(first.firstSettledAt) + 30 minutes + bound(later, 0, 3650 days));
        (, bool isFinal) = scorer.roundOf(e, 0);
        assertTrue(isFinal);
        vm.expectRevert(Scorer.RoundFinal.selector);
        scorer.settle(e, 0, lockRound, targetRound);
        (Scorer.Round memory after_,) = scorer.roundOf(e, 0);
        assertEq(keccak256(abi.encode(after_)), keccak256(abi.encode(fixedRound)));
    }

    function testFuzz_scoreOnlyOncePerEpoch(uint64 forecast, uint8 tries) public {
        vm.assume(forecast != 0);
        uint32 e = core.currentEpoch();
        vm.prank(alice);
        core.submit(_p(forecast, 0, 0), false, e);
        uint256 lockAt = scorer.lockTime(e);
        fBtc.set(1, 6_000_000_000_000, lockAt - 60);
        fBtc.set(2, 6_100_000_000_000, lockAt + 6 hours - 60);
        vm.warp(lockAt + 6 hours + 1);
        scorer.settle(e, 0, 1, 2);
        vm.warp(block.timestamp + 30 minutes);
        scorer.score(alice, e);
        (uint32 epochs, uint32 forecasts, uint32 wins, int64 total) = scorer.statsOf(alice);
        for (uint256 i = 0; i < (tries % 4) + 1; i++) {
            vm.expectRevert(Scorer.AlreadyScored.selector);
            scorer.score(alice, e);
            address[] memory again = new address[](3);
            again[0] = alice;
            again[1] = alice;
            again[2] = alice;
            scorer.scoreMany(again, e); // skipped, not counted again
        }
        (uint32 epochs2, uint32 forecasts2, uint32 wins2, int64 total2) = scorer.statsOf(alice);
        assertEq(epochs2, epochs);
        assertEq(forecasts2, forecasts);
        assertEq(wins2, wins);
        assertEq(total2, total);
        assertEq(epochs, 1);
        assertEq(forecasts, 1);
        assertLe(total, 100);
        assertGe(total, -100);
    }

    function _p(uint64 a, uint64 b, uint64 c) internal pure returns (uint64[3] memory p) {
        p[0] = a;
        p[1] = b;
        p[2] = c;
    }
}

/// @dev Positive controls for the opcode scanner. Not part of the project.
contract DelegateProbe {
    function run(address logic) external returns (bool ok) {
        (ok,) = logic.delegatecall("");
    }
}
