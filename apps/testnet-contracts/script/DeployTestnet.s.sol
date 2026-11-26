// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {TapeoutTestnetSiteRegistry} from "../contracts/TapeoutTestnetSiteRegistry.sol";
import {TapeoutTestnetFactory} from "../contracts/TapeoutTestnetFactory.sol";
import {TapeoutTestnetProcessor} from "../contracts/TapeoutTestnetProcessor.sol";
import {TapeoutTestnetOpener} from "../contracts/TapeoutTestnetOpener.sol";
import {TapeoutTestnetDomainBinding} from "../contracts/TapeoutTestnetDomainBinding.sol";

/// @notice Deploy TapeKit-compatible DeWEB stack on X Layer testnet (chain 1952).
contract DeployTestnet is Script {
    function run() external {
        vm.startBroadcast();

        TapeoutTestnetSiteRegistry siteReg = new TapeoutTestnetSiteRegistry();
        TapeoutTestnetFactory factory = new TapeoutTestnetFactory();
        TapeoutTestnetProcessor processor = new TapeoutTestnetProcessor();
        factory.registerCPU(address(processor));
        TapeoutTestnetOpener opener = new TapeoutTestnetOpener(address(siteReg), address(factory));
        siteReg.setOpener(address(opener));
        TapeoutTestnetDomainBinding binding = new TapeoutTestnetDomainBinding(address(opener));

        vm.stopBroadcast();

        console2.log("chainId", block.chainid);
        console2.log("siteRegistry", address(siteReg));
        console2.log("factory", address(factory));
        console2.log("processor", address(processor));
        console2.log("opener", address(opener));
        console2.log("domainBinding", address(binding));
        console2.log("monthlyFee", binding.monthlyFee());
    }
}