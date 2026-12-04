// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Fee constants aligned with live X Layer mainnet (196) at parity deploy time.
/// @dev Tapehost testnet 1952 simulation — not TapeOut production bytecode. Re-read mainnet before redeploy.
library TapekitL2ParityFees {
    uint256 internal constant OPEN_FEE_WEI = 80_000_000_000_000_000; // opener.FEE() on 196
    uint256 internal constant TAPEOUT_FEE_WEI = 1_300_000_000_000_000;
    uint256 internal constant TRANSISTOR_MINT_PRICE_WEI = 100_000_000_000_000;
    uint256 internal constant TRANSISTOR_PROTOCOL_FEE_WEI = 660_000_000_000_000;
}