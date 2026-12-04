// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TapekitL2ParityFees} from "./TapekitL2ParityFees.sol";

/// @notice OrderGuard-shaped processor: tapeout mints circuit NFT after transistor purchase.
contract TapekitL2ParityProcessor {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);

    address public immutable transistors;
    uint256 public constant TAPEOUT_FEE = TapekitL2ParityFees.TAPEOUT_FEE_WEI;

    uint256 public nextTokenId;
    mapping(uint256 => address) private _owners;

    constructor(address transistors_) {
        transistors = transistors_;
    }

    function tapeout(bytes calldata /*netlist*/, uint32 /*nIn*/, uint32 /*nOut*/) external payable {
        require(msg.value >= TAPEOUT_FEE, "tapeout fee");
        uint256 id = ++nextTokenId;
        _owners[id] = msg.sender;
        emit Transfer(address(0), msg.sender, id);
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        address o = _owners[tokenId];
        require(o != address(0), "no token");
        return o;
    }

    function name() external pure returns (string memory) {
        return "Tapehost TapeKit Parity Processor";
    }
}