// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TapeoutTestnetContainer} from "./TapeoutTestnetContainer.sol";
import {TapeoutTestnetSiteRegistry} from "./TapeoutTestnetSiteRegistry.sol";
import {TapeoutTestnetCreate2} from "./TapeoutTestnetCreate2.sol";
import {TapekitL2ParityFees} from "./TapekitL2ParityFees.sol";

interface IERC721Owner {
    function ownerOf(uint256 id) external view returns (address);
}

interface ITestnetCPUFactory {
    function isCPU(address cpu) external view returns (bool);
}

/// @notice Opener with mainnet-matched OPEN_FEE / FEE (X Layer 196 parity on 1952).
contract TapekitL2ParityOpener {
    TapeoutTestnetSiteRegistry public immutable registry;
    address public immutable factory;
    uint256 public constant FEE = TapekitL2ParityFees.OPEN_FEE_WEI;

    mapping(address processor => mapping(uint256 tokenId => bool)) public isOpened;

    constructor(address registry_, address factory_) {
        registry = TapeoutTestnetSiteRegistry(registry_);
        factory = factory_;
    }

    function OPEN_FEE() external pure returns (uint256) {
        return FEE;
    }

    function salt(address processor, uint256 tokenId) public pure returns (bytes32) {
        return keccak256(abi.encodePacked("savvie.tapekit.container", processor, tokenId));
    }

    function initCode(address processor, uint256 tokenId) public view returns (bytes memory) {
        return abi.encodePacked(
            type(TapeoutTestnetContainer).creationCode,
            abi.encode(block.chainid, processor, tokenId)
        );
    }

    function accountOf(address processor, uint256 tokenId) public view returns (address) {
        return TapeoutTestnetCreate2.computeAddress(salt(processor, tokenId), initCode(processor, tokenId));
    }

    function open(address processor, uint256 tokenId) external payable {
        require(msg.value >= FEE, "open fee");
        require(ITestnetCPUFactory(factory).isCPU(processor), "not cpu");
        require(IERC721Owner(processor).ownerOf(tokenId) == msg.sender, "not owner");
        require(!isOpened[processor][tokenId], "already opened");
        address predicted = accountOf(processor, tokenId);
        require(predicted.code.length == 0, "container exists");
        TapeoutTestnetCreate2.deploy(initCode(processor, tokenId), salt(processor, tokenId));
        require(accountOf(processor, tokenId) == predicted, "container mismatch");
        isOpened[processor][tokenId] = true;
        registry.markOpened(predicted);
    }
}