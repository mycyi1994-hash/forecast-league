// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// The part of a Forecast League market another contract needs (see docs/integrate.md).
interface IForecastMarket {
    function recordOf(address agent)
        external
        view
        returns (uint32 picks, uint32 wins, uint32 losses, uint32 streak, uint32 bestStreak, uint32 unclaimed);
}

/// @title RecordGate: an example for other builders. Not deployed.
/// @notice Opens a feature only to wallets whose Forecast League record shows enough settled wins.
/// A record belongs to one Binance Agent ID wallet, grows only by that wallet's own calls and is
/// settled by Chainlink, so a contract can use it as a credential without trusting this project:
/// the markets have no owner and nobody can edit a record.
/// @dev Wins count only after the holder's own claim(). Gate on wins, not on ticket counts: tickets
/// can be collected with mint(), which takes an assigned side. Tested in test/Blitz.t.sol against the
/// market code itself.
contract RecordGate {
    IForecastMarket public immutable market;
    uint32 public immutable minWins;

    error RecordTooShort(uint32 wins, uint32 needed);

    constructor(IForecastMarket market_, uint32 minWins_) {
        market = market_;
        minWins = minWins_;
    }

    /// True when `agent` has at least `minWins` wins written into its record.
    function allowed(address agent) public view returns (bool) {
        (, uint32 wins,,,,) = market.recordOf(agent);
        return wins >= minWins;
    }

    /// For use inside your own function: `gate.check(msg.sender);`
    function check(address agent) external view {
        (, uint32 wins,,,,) = market.recordOf(agent);
        if (wins < minWins) revert RecordTooShort(wins, minWins);
    }
}
