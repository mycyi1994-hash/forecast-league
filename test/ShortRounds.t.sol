// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Rounds} from "../src/Rounds.sol";
import {ShortRounds} from "../src/ShortRounds.sol";
import {BlitzAgentID, BlitzSquadsMock, BlitzFeedMock} from "./Rounds.t.sol";

/// @dev ShortRounds is src/Rounds.sol with three changes: a round may be as short as five minutes,
///      the oldest feed price it accepts is set at deployment (one minute to 30 minutes), and
///      the contract carries its market's label in `market()` and `name()`. These tests cover
///      the changes and check that nothing else moved: at a one-hour round length with a
///      30-minute limit the two contracts must answer every other read the same way.
contract ShortRoundsTest is Test {
    BlitzAgentID aid;
    BlitzFeedMock feed;
    BlitzSquadsMock squads;
    ShortRounds five;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    uint256 constant ROUND = 5 minutes;
    uint256 constant T0 = 1_795_046_400; // a boundary of every round length used here
    uint32 constant R0 = uint32(T0 / ROUND); // the 5-minute round that opens at T0
    bytes32 constant LABEL = "TEST 5m";

    function setUp() public {
        assertEq(T0 % 1 hours, 0);
        aid = new BlitzAgentID();
        feed = new BlitzFeedMock();
        squads = new BlitzSquadsMock();
        five = _market(5 minutes);
        aid.give(alice);
        aid.give(bob);
        vm.warp(T0 + 10);
    }

    /// @dev A market on the mock feed with the limit the once-a-minute feeds get: half a round, at most 30 minutes.
    function _market(uint256 length) internal returns (ShortRounds) {
        return _market(length, length / 2 < 30 minutes ? length / 2 : 30 minutes);
    }

    function _market(uint256 length, uint256 maxLag) internal returns (ShortRounds) {
        return new ShortRounds(address(aid), address(feed), address(squads), length, maxLag, LABEL);
    }

    /// @dev Feed updates every `every` seconds from `from` to `to`.
    function _fill(uint256 from, uint256 to, uint256 every, int256 base, int256 stepPerUpdate) internal {
        int256 p = base;
        for (uint256 t = from; t <= to; t += every) {
            feed.push(t, p);
            p += stepPerUpdate;
        }
    }

    function _lock(uint32 r) internal pure returns (uint256) {
        return (uint256(r) + 1) * ROUND;
    }

    function _target(uint32 r) internal pure returns (uint256) {
        return (uint256(r) + 2) * ROUND;
    }

    // ------------------------------------------------------- the two changes

    function test_maxLagIsSetAtDeploymentBetweenOneAndThirtyMinutes() public {
        assertEq(five.MAX_LAG(), 150);
        assertEq(_market(5 minutes, 15 minutes).MAX_LAG(), 15 minutes); // longer than the round itself: a slow feed
        assertEq(_market(5 minutes, 1 minutes).MAX_LAG(), 60);
        assertEq(_market(1 hours, 30 minutes).MAX_LAG(), 30 minutes);
        assertEq(_market(7 days, 30 minutes).MAX_LAG(), 30 minutes);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(5 minutes, 59);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(5 minutes, 0);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(1 hours, 30 minutes + 1);
    }

    function test_theLabelNamesTheMarket() public {
        ShortRounds sol = new ShortRounds(address(aid), address(feed), address(squads), 5 minutes, 15 minutes, "SOL 5m");
        assertEq(sol.market(), "SOL 5m");
        assertEq(sol.name(), "Forecast League SOL 5m");
        assertEq(sol.symbol(), "ROUNDS");
        assertEq(five.name(), "Forecast League TEST 5m");
        ShortRounds longest =
            new ShortRounds(address(aid), address(feed), address(squads), 5 minutes, 150, "ABCDEFGHIJ 12345");
        assertEq(longest.market(), "ABCDEFGHIJ 12345"); // 16 characters
        assertEq(new ShortRounds(address(aid), address(feed), address(squads), 5 minutes, 150, "z").market(), "z");
    }

    function test_rejectsLabelsThatAreNotPlainText() public {
        bytes32[9] memory bad = [
            bytes32(0), // empty
            bytes32("SOL<5m"),
            bytes32('SOL"5m'),
            bytes32("SOL/USD"),
            bytes32("SOL_5m"),
            bytes32("ABCDEFGHIJ1234567"), // 17 characters
            bytes32(hex"534f4c00356d"), // a character after the end
            bytes32(hex"00534f4c"), // starts with the end
            bytes32(hex"534f4cc3a9") // not ASCII
        ];
        for (uint256 i = 0; i < bad.length; i++) {
            vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
            new ShortRounds(address(aid), address(feed), address(squads), 5 minutes, 150, bad[i]);
        }
    }

    function test_rejectsRoundLengthsOutOfRange() public {
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(5 minutes - 1, 150);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(0, 150);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        _market(7 days + 1, 150);
        assertEq(_market(5 minutes, 150).ROUND(), 5 minutes);
        assertEq(_market(7 days, 150).ROUND(), 7 days);
    }

    function test_constructorRejectsAddressesWithoutCode() public {
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        new ShortRounds(address(0x1234), address(feed), address(squads), 5 minutes, 150, LABEL);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        new ShortRounds(address(aid), address(0x1234), address(squads), 5 minutes, 150, LABEL);
        vm.expectRevert(ShortRounds.BadConstructorArgument.selector);
        new ShortRounds(address(aid), address(feed), address(0x1234), 5 minutes, 150, LABEL);
    }

    // ------------------------------------------------- a five-minute round

    function test_roundTimes() public view {
        assertEq(five.ROUND(), 5 minutes);
        assertEq(five.currentRound(), R0);
        assertEq(five.lockTime(R0), T0 + 5 minutes);
        assertEq(five.targetTime(R0), T0 + 10 minutes);
    }

    function test_winAndLossInTenMinutes() public {
        vm.prank(alice);
        five.up();
        vm.prank(bob);
        five.down();
        _fill(T0, _target(R0) + 120, 60, 60_000e8, 1e8); // rising, one update a minute

        // Not finished at the target time itself.
        vm.warp(_target(R0));
        vm.prank(alice);
        vm.expectRevert(ShortRounds.NothingToClaim.selector);
        five.claim();

        vm.warp(_target(R0) + 1);
        vm.prank(alice);
        five.claim();
        (uint64 p0, uint64 p1, uint8 outcome, bool finished) = five.resultOf(R0);
        assertTrue(finished);
        assertEq(outcome, 1);
        assertEq(p0, uint64(uint256(60_000e8 + 5e8))); // the update at the lock time, five minutes in
        assertEq(p1, uint64(uint256(60_000e8 + 10e8)));

        (uint32 picks, uint32 wins, uint32 losses, uint32 streak,, uint32 pending) = five.recordOf(alice);
        assertEq(picks, 1);
        assertEq(wins, 1);
        assertEq(losses, 0);
        assertEq(streak, 1);
        assertEq(pending, 0);

        vm.prank(bob);
        five.claim();
        (, wins, losses,,,) = five.recordOf(bob);
        assertEq(wins, 0);
        assertEq(losses, 1);
    }

    function test_onePickPerFiveMinuteRoundAndTheNextRoundIsOpenAtTheBoundary() public {
        vm.prank(alice);
        five.up();
        vm.prank(alice);
        vm.expectRevert(ShortRounds.AlreadyPicked.selector);
        five.down();
        vm.warp(_lock(R0) - 1);
        vm.prank(alice);
        vm.expectRevert(ShortRounds.AlreadyPicked.selector);
        five.up();
        // A transaction mined exactly at the boundary belongs to the round that starts there.
        vm.warp(_lock(R0));
        vm.prank(alice);
        five.down();
        assertEq(five.pickOf(alice, R0), 1);
        assertEq(five.pickOf(alice, R0 + 1), 2);
        assertEq(five.roundMinted(R0), 1);
        assertEq(five.roundMinted(R0 + 1), 1);
    }

    function test_onlyAgentIdHoldersCanPick() public {
        address stranger = address(0x5712);
        vm.prank(stranger);
        vm.expectRevert(ShortRounds.NotAgentIdHolder.selector);
        five.up();
        vm.prank(stranger);
        vm.expectRevert(ShortRounds.NotAgentIdHolder.selector);
        five.mint();
    }

    // ------------------------------------------------------- staleness limit

    function test_aPriceExactlyHalfARoundOldIsUsed() public {
        vm.prank(alice);
        five.up();
        uint256 lock = _lock(R0);
        uint256 target = _target(R0);
        feed.push(lock - 150, 100e8); // exactly MAX_LAG before the lock time
        feed.push(target - 150, 120e8); // exactly MAX_LAG before the target time
        feed.push(target + 30, 90e8); // after the target: ignored
        vm.warp(target + 31);
        five.settle(R0);
        (uint64 p0, uint64 p1, uint8 outcome,) = five.resultOf(R0);
        assertEq(p0, 100e8);
        assertEq(p1, 120e8);
        assertEq(outcome, 1);
    }

    function test_voidWhenTheLockPriceIsOlderThanHalfARound() public {
        vm.prank(alice);
        five.up();
        uint256 lock = _lock(R0);
        uint256 target = _target(R0);
        feed.push(lock - 151, 100e8); // one second too old for the lock time
        feed.push(target - 60, 120e8);
        vm.warp(target + 1);
        vm.prank(alice);
        five.claim();
        (uint64 p0, uint64 p1, uint8 outcome, bool finished) = five.resultOf(R0);
        assertTrue(finished);
        assertEq(outcome, 4);
        assertEq(p0, 0);
        assertEq(p1, 0);
        (uint32 picks, uint32 wins, uint32 losses, uint32 streak,, uint32 pending) = five.recordOf(alice);
        assertEq(picks, 1);
        assertEq(wins + losses + streak + pending, 0);
    }

    function test_voidWhenTheTargetPriceIsOlderThanHalfARound() public {
        vm.prank(alice);
        five.down();
        uint256 lock = _lock(R0);
        uint256 target = _target(R0);
        feed.push(lock - 10, 100e8);
        // No update in the 151 seconds before the target time: the lock update is the latest one.
        feed.push(target + 5, 80e8);
        vm.warp(target + 6);
        five.settle(R0);
        (,, uint8 outcome,) = five.resultOf(R0);
        assertEq(outcome, 4);
    }

    function test_thirtyMinutesIsNotEnoughForAShortRoundButIsForTheDeployedOnes() public {
        // The same feed history: one update 20 minutes before each reference time of an hourly round.
        ShortRounds half = _market(30 minutes);
        ShortRounds hourly = _market(1 hours);
        vm.prank(alice);
        half.up();
        vm.prank(alice);
        hourly.up();
        uint32 rh = uint32(T0 / 30 minutes);
        uint32 r1 = uint32(T0 / 1 hours);
        feed.push(T0 + 10 minutes, 100e8); // 20 minutes before T0 + 30 minutes
        feed.push(T0 + 40 minutes, 110e8); // 20 minutes before T0 + 60 minutes
        feed.push(T0 + 100 minutes, 120e8); // 20 minutes before T0 + 120 minutes
        vm.warp(T0 + 2 hours + 1);
        half.settle(rh); // lock T0 + 30 min, target T0 + 60 min: both prices are 20 minutes old, limit 15
        hourly.settle(r1); // lock T0 + 60 min, target T0 + 120 min: both 20 minutes old, limit 30
        (,, uint8 outcomeHalf,) = half.resultOf(rh);
        (uint64 p0, uint64 p1, uint8 outcomeHourly,) = hourly.resultOf(r1);
        assertEq(outcomeHalf, 4);
        assertEq(outcomeHourly, 1);
        assertEq(p0, 110e8);
        assertEq(p1, 120e8);
    }

    function test_pushWhenThePriceDidNotMove() public {
        vm.prank(alice);
        five.up();
        _fill(T0, _target(R0) + 60, 60, 60_000e8, 0);
        vm.warp(_target(R0) + 61);
        vm.prank(alice);
        five.claim();
        (,, uint8 outcome,) = five.resultOf(R0);
        assertEq(outcome, 3);
        (, uint32 wins, uint32 losses,,,) = five.recordOf(alice);
        assertEq(wins + losses, 0);
    }

    // --------------------------- a feed whose slowest update interval is 10 minutes

    /// @dev Updates at T0 - 400, T0 + 200 and T0 + 800 (600 seconds apart) with prices 100, 101, 102.
    function _slowFeed() internal {
        feed.push(T0 - 400, 100e8);
        feed.push(T0 + 200, 101e8);
        feed.push(T0 + 800, 102e8);
    }

    function test_aTenMinuteFeedSettlesFiveMinuteRoundsWithAFifteenMinuteLimit() public {
        ShortRounds slow = _market(5 minutes, 15 minutes);
        vm.prank(alice);
        slow.up(); // round R0: lock T0 + 300, target T0 + 600
        vm.warp(T0 + 310);
        vm.prank(alice);
        slow.up(); // round R0 + 1: lock T0 + 600, target T0 + 900
        _slowFeed();
        vm.warp(T0 + 901);
        vm.prank(alice);
        slow.claim();
        // R0: the update at T0 + 200 is the latest one at both times, so the price did not move: a push.
        (uint64 p0, uint64 p1, uint8 outcome,) = slow.resultOf(R0);
        assertEq(p0, 101e8);
        assertEq(p1, 101e8);
        assertEq(outcome, 3);
        // R0 + 1: 101 at the lock (400 seconds old), 102 at the target (100 seconds old): up.
        (p0, p1, outcome,) = slow.resultOf(R0 + 1);
        assertEq(p0, 101e8);
        assertEq(p1, 102e8);
        assertEq(outcome, 1);
        (uint32 picks, uint32 wins, uint32 losses,,, uint32 unclaimed) = slow.recordOf(alice);
        assertEq(picks, 2);
        assertEq(wins, 1);
        assertEq(losses, 0);
        assertEq(unclaimed, 0);
    }

    function test_theSameRoundsAreVoidWithTheHalfRoundLimit() public {
        vm.prank(alice);
        five.up();
        vm.warp(T0 + 310);
        vm.prank(alice);
        five.up();
        _slowFeed();
        vm.warp(T0 + 901);
        vm.prank(alice);
        five.claim();
        (,, uint8 first,) = five.resultOf(R0); // the target price is 400 seconds old, limit 150
        (,, uint8 second,) = five.resultOf(R0 + 1); // the lock price is 400 seconds old
        assertEq(first, 4);
        assertEq(second, 4);
    }

    function test_voidWhenTheSlowFeedIsLaterThanTheLimit() public {
        ShortRounds slow = _market(5 minutes, 15 minutes);
        vm.prank(alice);
        slow.down();
        uint256 lock = _lock(R0);
        feed.push(lock - 901, 100e8); // one second too old for the lock time
        feed.push(lock + 100, 99e8);
        vm.warp(_target(R0) + 1);
        slow.settle(R0);
        (uint64 p0, uint64 p1, uint8 outcome,) = slow.resultOf(R0);
        assertEq(outcome, 4);
        assertEq(p0 + p1, 0);
    }

    function test_aPriceExactlyFifteenMinutesOldIsUsed() public {
        ShortRounds slow = _market(5 minutes, 15 minutes);
        vm.prank(alice);
        slow.down();
        uint256 lock = _lock(R0);
        feed.push(lock - 900, 100e8); // exactly MAX_LAG before the lock time
        feed.push(lock + 100, 99e8);
        vm.warp(_target(R0) + 1);
        slow.settle(R0);
        (uint64 p0, uint64 p1, uint8 outcome,) = slow.resultOf(R0);
        assertEq(p0, 100e8);
        assertEq(p1, 99e8);
        assertEq(outcome, 2);
    }

    // ------------------------------------------------------------- claiming

    function test_claimWritesAtMostTwelveShortRounds() public {
        // Thirteen five-minute rounds in a row, then one claim call for twelve and one for the last.
        for (uint32 k = 0; k < 13; k++) {
            vm.warp(T0 + uint256(k) * ROUND + 20);
            vm.prank(alice);
            five.up();
        }
        _fill(T0, T0 + 16 * ROUND, 60, 60_000e8, 1e8);
        vm.warp(T0 + 15 * ROUND + 1); // the thirteenth round (R0 + 12) finished at T0 + 14 rounds
        vm.prank(alice);
        five.claim();
        (uint32 picks, uint32 wins,,,, uint32 pending) = five.recordOf(alice);
        assertEq(picks, 13);
        assertEq(wins, 12);
        assertEq(pending, 1);
        vm.prank(alice);
        five.claim();
        (, wins,,,, pending) = five.recordOf(alice);
        assertEq(wins, 13);
        assertEq(pending, 0);
    }

    function test_anOldShortRoundStillSettlesADayLater() public {
        vm.prank(alice);
        five.up();
        _fill(T0, T0 + 1 days + 600, 60, 60_000e8, 1e8); // 1,450 feed rounds after the pick
        vm.warp(T0 + 1 days + 601);
        vm.prank(alice);
        five.claim();
        (uint64 p0, uint64 p1, uint8 outcome,) = five.resultOf(R0);
        assertEq(outcome, 1);
        assertEq(p0, uint64(uint256(60_000e8 + 5e8)));
        assertEq(p1, uint64(uint256(60_000e8 + 10e8)));
    }

    function test_ticketsCannotBeMoved() public {
        vm.prank(alice);
        five.up();
        vm.prank(alice);
        vm.expectRevert(ShortRounds.NonTransferable.selector);
        five.transferFrom(alice, bob, 1);
        assertEq(five.ownerOf(1), alice);
        assertTrue(five.locked(1));
        assertEq(five.owner(), address(0));
        assertEq(five.mintPrice(), 0);
    }

    // ------------------------------------------------- the search, 5 minutes

    function testFuzz_searchMatchesAPlainScan(uint256 seed, uint256 lockOffset) public {
        vm.prank(alice);
        five.up();
        uint256 lock = _lock(R0);
        uint256 target = _target(R0);
        uint256 t = T0 - 600;
        uint256 n;
        uint256 lockAt;
        int256 lockPrice;
        uint256 targetAt;
        int256 targetPrice;
        lockOffset = bound(lockOffset, 0, 3);
        // Irregular updates, 5 to 260 seconds apart (so some gaps are longer than MAX_LAG), until past the target.
        while (t <= target + 400 && n < 400) {
            seed = uint256(keccak256(abi.encode(seed)));
            int256 price = int256(50_000e8 + (seed % 20_000e8));
            uint256 at = t;
            // Sometimes land exactly on a reference time.
            if (lockOffset == 1 && at < lock && at + 260 > lock) at = lock;
            if (lockOffset == 2 && at < target && at + 260 > target) at = target;
            feed.push(at, price);
            n++;
            if (at <= lock) (lockAt, lockPrice) = (at, price);
            if (at <= target) (targetAt, targetPrice) = (at, price);
            t = at + 5 + ((seed >> 64) % 256);
        }
        vm.warp(t + 5);
        five.settle(R0);
        (uint64 p0, uint64 p1, uint8 outcome,) = five.resultOf(R0);
        bool ok = lockAt != 0 && lock - lockAt <= 150 && targetAt != 0 && target - targetAt <= 150;
        if (!ok) {
            assertEq(outcome, 4);
        } else {
            assertEq(p0, uint64(uint256(lockPrice)));
            assertEq(p1, uint64(uint256(targetPrice)));
            assertEq(outcome, targetPrice > lockPrice ? 1 : targetPrice < lockPrice ? 2 : 3);
        }
    }

    /// @dev The same check with a 15-minute limit and updates 5 to 1,284 seconds apart.
    function testFuzz_searchMatchesAPlainScanWithAFifteenMinuteLimit(uint256 seed, uint256 lockOffset) public {
        ShortRounds slow = _market(5 minutes, 15 minutes);
        vm.prank(alice);
        slow.up();
        uint256 lock = _lock(R0);
        uint256 target = _target(R0);
        uint256 t = T0 - 3000;
        uint256 n;
        uint256 lockAt;
        int256 lockPrice;
        uint256 targetAt;
        int256 targetPrice;
        lockOffset = bound(lockOffset, 0, 3);
        while (t <= target + 400 && n < 400) {
            seed = uint256(keccak256(abi.encode(seed)));
            int256 price = int256(50_000e8 + (seed % 3) * 1e8); // three levels, so pushes happen
            uint256 at = t;
            if (lockOffset == 1 && at < lock && at + 1284 > lock) at = lock;
            if (lockOffset == 2 && at < target && at + 1284 > target) at = target;
            feed.push(at, price);
            n++;
            if (at <= lock) (lockAt, lockPrice) = (at, price);
            if (at <= target) (targetAt, targetPrice) = (at, price);
            t = at + 5 + ((seed >> 64) % 1280);
        }
        vm.warp(t + 5);
        slow.settle(R0);
        (uint64 p0, uint64 p1, uint8 outcome,) = slow.resultOf(R0);
        bool ok = lockAt != 0 && lock - lockAt <= 900 && targetAt != 0 && target - targetAt <= 900;
        if (!ok) {
            assertEq(outcome, 4);
        } else {
            assertEq(p0, uint64(uint256(lockPrice)));
            assertEq(p1, uint64(uint256(targetPrice)));
            assertEq(outcome, targetPrice > lockPrice ? 1 : targetPrice < lockPrice ? 2 : 3);
        }
    }

    // ------------------------------- nothing else moved: same answers at 1 hour

    /// @dev The deployed markets run src/Rounds.sol. With a one-hour round and the same limit
    ///      (30 minutes), the same calls on the same feed must give the same reads, ticket
    ///      metadata included. Only `name()` differs: it carries the market's label.
    function testFuzz_sameAnswersAsRoundsAtOneHour(uint256 seed) public {
        Rounds a = new Rounds(address(aid), address(feed), address(squads), 1 hours);
        ShortRounds b = _market(1 hours, 30 minutes);
        assertEq(a.MAX_LAG(), b.MAX_LAG());
        squads.set(alice, bob);
        address[3] memory who = [alice, bob, address(0xCA401)];
        aid.give(who[2]);
        uint256 t = T0;
        uint32 first = uint32(T0 / 1 hours);
        // Six hourly rounds of picks with an irregular feed (gaps of 1 to 50 minutes: some rounds are void).
        for (uint256 k = 0; k < 6; k++) {
            for (uint256 w = 0; w < 3; w++) {
                seed = uint256(keccak256(abi.encode(seed)));
                uint256 action = seed % 4; // 0 nothing, 1 up, 2 down, 3 assigned side
                if (action == 0) continue;
                vm.warp(T0 + k * 1 hours + 30 + w);
                vm.startPrank(who[w]);
                if (action == 1) {
                    a.up();
                    b.up();
                } else if (action == 2) {
                    a.down();
                    b.down();
                } else {
                    a.mint();
                    b.mint();
                }
                vm.stopPrank();
            }
        }
        while (t <= T0 + 9 hours) {
            seed = uint256(keccak256(abi.encode(seed)));
            feed.push(t, int256(50_000e8 + (seed % 3) * 1e8)); // three price levels, so pushes happen
            t += 60 + ((seed >> 64) % 2941);
        }
        vm.warp(T0 + 9 hours + 1);
        for (uint256 w = 0; w < 3; w++) {
            (uint32 picksA,,,,,) = a.recordOf(who[w]);
            if (picksA == 0) {
                vm.expectRevert(Rounds.NothingToClaim.selector);
                a.claimFor(who[w]);
                vm.expectRevert(ShortRounds.NothingToClaim.selector);
                b.claimFor(who[w]);
                continue;
            }
            a.claimFor(who[w]);
            b.claimFor(who[w]);
            assertEq(abi.encode(_record(address(a), who[w])), abi.encode(_record(address(b), who[w])));
        }
        for (uint32 r = first; r < first + 6; r++) {
            (uint64 a0, uint64 a1, uint8 ao, bool af) = a.resultOf(r);
            (uint64 b0, uint64 b1, uint8 bo, bool bf) = b.resultOf(r);
            assertEq(a0, b0);
            assertEq(a1, b1);
            assertEq(ao, bo);
            assertEq(af, bf);
            assertEq(a.roundMinted(r), b.roundMinted(r));
        }
        assertEq(a.totalSupply(), b.totalSupply());
        assertEq(a.totalPlayers(), b.totalPlayers());
        assertEq(a.squadTickets(bob), b.squadTickets(bob));
        for (uint256 id = 1; id <= a.totalSupply(); id++) {
            assertEq(a.ownerOf(id), b.ownerOf(id));
            assertEq(keccak256(bytes(a.tokenURI(id))), keccak256(bytes(b.tokenURI(id))));
        }
    }

    function _record(address market, address agent) internal view returns (uint32[6] memory out) {
        (out[0], out[1], out[2], out[3], out[4], out[5]) = Rounds(market).recordOf(agent);
    }
}
