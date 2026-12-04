// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TapekitL2ParityFees} from "./TapekitL2ParityFees.sol";

/// @notice TapeKit-shaped transistor shop for 1952 parity (catalog 0 NAND).
contract TapekitL2ParityTransistors {
    uint256 public mintPrice;
    uint256 public protocolFee;

    constructor() {
        mintPrice = TapekitL2ParityFees.TRANSISTOR_MINT_PRICE_WEI;
        protocolFee = TapekitL2ParityFees.TRANSISTOR_PROTOCOL_FEE_WEI;
    }

    function mint(uint256 catalogId, uint256 amount) external payable {
        require(catalogId == 0, "catalog");
        require(amount > 0, "amount");
        uint256 need = mintPrice * amount + protocolFee;
        require(msg.value >= need, "fee");
    }
}