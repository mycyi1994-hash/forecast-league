// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ShortRounds} from "../../src/ShortRounds.sol";

/// @dev Do past 5, 15 and 30 minute rounds settle from the real Chainlink feeds on BNB Chain, and
///      what does a claim cost? Runs against a fork; deploys nothing on mainnet.
contract ShortRoundsForkTest is Test {
    address constant REGISTRY = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;
    address constant SQUADS = 0x1eAeEE5BA7582858b266920E79938203E92120D0;
    address constant HOLDER = 0x2a2F48145780639dbD91e748dF157F35283165Da;
    address constant ETH_USD = 0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e;
    address constant BNB_USD = 0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE;
    address constant BTC_USD = 0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf;

    function setUp() public {
        vm.createSelectFork("bsc");
    }

    /// @dev Tickets in the `count` rounds that finished most recently, then one claim per 12 rounds.
    function _playPastRounds(address feed, uint256 length, uint32 count, string memory label) internal {
        uint256 nowTime = block.timestamp;
        ShortRounds market = new ShortRounds(REGISTRY, feed, SQUADS, length);
        uint32 current = uint32(nowTime / length);
        for (uint32 k = count + 1; k >= 2; k--) {
            vm.warp(uint256(current - k) * length + 20);
            vm.prank(HOLDER);
            market.mint();
        }
        vm.warp(nowTime);
        uint256 left = count;
        while (left > 0) {
            uint256 gasBefore = gasleft();
            vm.prank(HOLDER);
            market.claim();
            uint256 wrote = left > 12 ? 12 : left;
            emit log_named_uint(string.concat(label, ": gas of a claim that settles this many rounds"), wrote);
            emit log_named_uint(string.concat(label, ": gas"), gasBefore - gasleft());
            left -= wrote;
        }
        uint256 decided;
        for (uint32 k = count + 1; k >= 2; k--) {
            (uint64 p0, uint64 p1, uint8 outcome, bool finished) = market.resultOf(current - k);
            assertTrue(finished);
            assertTrue(outcome == 1 || outcome == 2 || outcome == 3, "a past round must settle from the real feed");
            assertGt(p0, 0);
            assertGt(p1, 0);
            if (outcome != 3) decided++;
        }
        emit log_named_uint(string.concat(label, ": rounds played"), count);
        emit log_named_uint(string.concat(label, ": rounds with a different price at lock and target"), decided);
        (uint32 picks, uint32 wins, uint32 losses,,, uint32 unclaimed) = market.recordOf(HOLDER);
        assertEq(picks, count);
        assertEq(unclaimed, 0);
        assertEq(wins + losses, decided);
    }

    function test_fiveMinuteBtcRoundsSettleFromTheRealFeed() public {
        _playPastRounds(BTC_USD, 5 minutes, 36, "BTC/USD 5 min");
    }

    function test_fifteenMinuteBtcRoundsSettleFromTheRealFeed() public {
        _playPastRounds(BTC_USD, 15 minutes, 24, "BTC/USD 15 min");
    }

    function test_thirtyMinuteBtcRoundsSettleFromTheRealFeed() public {
        _playPastRounds(BTC_USD, 30 minutes, 24, "BTC/USD 30 min");
    }

    function test_fiveMinuteEthRoundsSettleFromTheRealFeed() public {
        _playPastRounds(ETH_USD, 5 minutes, 36, "ETH/USD 5 min");
    }

    function test_fiveMinuteBnbRoundsSettleFromTheRealFeed() public {
        _playPastRounds(BNB_USD, 5 minutes, 36, "BNB/USD 5 min");
    }
}
