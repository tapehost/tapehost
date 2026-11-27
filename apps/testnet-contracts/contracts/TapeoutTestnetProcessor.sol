// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Minimal circuit NFT (ERC-721 subset) for Tapehost testnet publish path.
contract TapeoutTestnetProcessor {
    mapping(uint256 => address) internal _owners;
    uint256 public nextTokenId = 1;

    function mint() external returns (uint256 id) {
        id = nextTokenId++;
        _owners[id] = msg.sender;
    }

    function ownerOf(uint256 id) external view returns (address) {
        address o = _owners[id];
        require(o != address(0), "no token");
        return o;
    }

    function name() external pure returns (string memory) {
        return "Tapehost Testnet Processor";
    }
}