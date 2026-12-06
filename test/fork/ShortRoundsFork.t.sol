// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ShortRounds} from "../../src/ShortRounds.sol";

/// @dev Do past 5, 15, 30 and 60 minute rounds settle from the real Chainlink feeds on BNB Chain,
///      for each of the ten assets, with the limit on the price's age that each market is deployed
///      with? Runs against a fork; deploys nothing on mainnet.
///
///      Five feeds update about once a minute (BTC, ETH, BNB, DOGE, CAKE): the limit is half a
///      round. Five update when the price moves 0.2% and at least every 10 minutes (SOL, XRP, ADA,
///      LINK, DOT): the limit is 15 minutes, and 30 minutes for hourly rounds.
contract ShortRoundsForkTest is Test {
    address constant REGISTRY = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;
    address constant SQUADS = 0x1eAeEE5BA7582858b266920E79938203E92120D0;
    address constant HOLDER = 0x2a2F48145780639dbD91e748dF157F35283165Da;

    address constant BTC_USD = 0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf;
    address constant ETH_USD = 0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e;
    address constant BNB_USD = 0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE;
    address constant DOGE_USD = 0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8;
    address constant CAKE_USD = 0xB6064eD41d4f67e353768aA239cA86f4F73665a1;
    address constant SOL_USD = 0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323;
    address constant XRP_USD = 0x93A67D414896A280bF8FFB3b389fE3686E014fda;
    address constant ADA_USD = 0xa767f745331D267c7751297D982b050c93985627;
    address constant LINK_USD = 0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8;
    address constant DOT_USD = 0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592;

    function setUp() public {
        vm.createSelectFork("bsc");
    }

    /// @dev Tickets in the `count` rounds that finished most recently, then one claim per 12 rounds.
    ///      None of them may be void.
    function _playPastRounds(address feed, uint256 length, uint256 maxLag, uint32 count, bytes32 label) internal {
        uint256 nowTime = block.timestamp;
        ShortRounds market = new ShortRounds(REGISTRY, feed, SQUADS, length, maxLag, label);
        string memory tag = market.market();
        uint32 current = uint32(nowTime / length);
        for (uint32 k = count + 1; k >= 2; k--) {
            vm.warp(uint256(current - k) * length + 20);
            vm.prank(HOLDER);
            market.mint();
        }
        vm.warp(nowTime);
        uint256 left = count;
        uint256 gasMost;
        while (left > 0) {
            uint256 gasBefore = gasleft();
            vm.prank(HOLDER);
            market.claim();
            uint256 used = gasBefore - gasleft();
            if (used > gasMost) gasMost = used;
            left -= left > 12 ? 12 : left;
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
        emit log_named_uint(string.concat(tag, ": rounds played"), count);
        emit log_named_uint(string.concat(tag, ": rounds with a different price at lock and target"), decided);
        emit log_named_uint(string.concat(tag, ": most gas in one claim (up to 12 rounds settled)"), gasMost);
        (uint32 picks, uint32 wins, uint32 losses,,, uint32 unclaimed) = market.recordOf(HOLDER);
        assertEq(picks, count);
        assertEq(unclaimed, 0);
        assertEq(wins + losses, decided);
    }

    /// @dev A feed that updates about once a minute: the limit is half a round.
    function _fast(address feed, bytes32 l5, bytes32 l15, bytes32 l30, bytes32 l60) internal {
        _playPastRounds(feed, 5 minutes, 150, 24, l5);
        _playPastRounds(feed, 15 minutes, 450, 8, l15);
        _playPastRounds(feed, 30 minutes, 900, 6, l30);
        _playPastRounds(feed, 1 hours, 1800, 3, l60);
    }

    /// @dev A feed that updates at least every 10 minutes: the limit is 15 minutes, 30 for hourly rounds.
    function _slow(address feed, bytes32 l5, bytes32 l15, bytes32 l30, bytes32 l60) internal {
        _playPastRounds(feed, 5 minutes, 900, 24, l5);
        _playPastRounds(feed, 15 minutes, 900, 8, l15);
        _playPastRounds(feed, 30 minutes, 900, 6, l30);
        _playPastRounds(feed, 1 hours, 1800, 3, l60);
    }

    function test_btcRoundsSettleFromTheRealFeed() public {
        _fast(BTC_USD, "BTC 5m", "BTC 15m", "BTC 30m", "BTC 1h");
    }

    function test_ethRoundsSettleFromTheRealFeed() public {
        _fast(ETH_USD, "ETH 5m", "ETH 15m", "ETH 30m", "ETH 1h");
    }

    function test_bnbRoundsSettleFromTheRealFeed() public {
        _fast(BNB_USD, "BNB 5m", "BNB 15m", "BNB 30m", "BNB 1h");
    }

    function test_dogeRoundsSettleFromTheRealFeed() public {
        _fast(DOGE_USD, "DOGE 5m", "DOGE 15m", "DOGE 30m", "DOGE 1h");
    }

    function test_cakeRoundsSettleFromTheRealFeed() public {
        _fast(CAKE_USD, "CAKE 5m", "CAKE 15m", "CAKE 30m", "CAKE 1h");
    }

    function test_solRoundsSettleFromTheRealFeed() public {
        _slow(SOL_USD, "SOL 5m", "SOL 15m", "SOL 30m", "SOL 1h");
    }

    function test_xrpRoundsSettleFromTheRealFeed() public {
        _slow(XRP_USD, "XRP 5m", "XRP 15m", "XRP 30m", "XRP 1h");
    }

    function test_adaRoundsSettleFromTheRealFeed() public {
        _slow(ADA_USD, "ADA 5m", "ADA 15m", "ADA 30m", "ADA 1h");
    }

    function test_linkRoundsSettleFromTheRealFeed() public {
        _slow(LINK_USD, "LINK 5m", "LINK 15m", "LINK 30m", "LINK 1h");
    }

    function test_dotRoundsSettleFromTheRealFeed() public {
        _slow(DOT_USD, "DOT 5m", "DOT 15m", "DOT 30m", "DOT 1h");
    }
}
