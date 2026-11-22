// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TapeoutTestnetContainer} from "./TapeoutTestnetContainer.sol";
import {TapeoutTestnetSiteRegistry} from "./TapeoutTestnetSiteRegistry.sol";

interface IERC721Owner {
    function ownerOf(uint256 id) external view returns (address);
}

/// @notice Opens a minimal container and marks it in SiteRegistry. Optional native fee (ignored if underpaid on test harness).
contract TapeoutTestnetOpener {
    TapeoutTestnetSiteRegistry public immutable registry;
    address public immutable factory;
    uint256 public constant FEE = 0;

    mapping(address processor => mapping(uint256 tokenId => bool)) public isOpened;
    mapping(address processor => mapping(uint256 tokenId => address)) public accountOf;

    constructor(address registry_, address factory_) {
        registry = TapeoutTestnetSiteRegistry(registry_);
        factory = factory_;
    }

    function open(address processor, uint256 tokenId) external payable {
        require(IERC721Owner(processor).ownerOf(tokenId) == msg.sender, "not owner");
        require(!isOpened[processor][tokenId], "already opened");
        TapeoutTestnetContainer container = new TapeoutTestnetContainer(msg.sender);
        accountOf[processor][tokenId] = address(container);
        isOpened[processor][tokenId] = true;
        registry.markOpened(address(container));
    }
}