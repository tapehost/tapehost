// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice ERC-6551-style container: token() identity for TapeKit kernel reverse resolution.
contract TapeoutTestnetContainer {
    uint256 public immutable chainId;
    address public immutable tokenContract;
    uint256 public immutable tokenId;

    constructor(uint256 chainId_, address tokenContract_, uint256 tokenId_) {
        chainId = chainId_;
        tokenContract = tokenContract_;
        tokenId = tokenId_;
    }

    function token() external view returns (uint256, address, uint256) {
        return (chainId, tokenContract, tokenId);
    }
}