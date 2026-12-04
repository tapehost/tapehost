// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {TapeoutTestnetSiteRegistry} from "../contracts/TapeoutTestnetSiteRegistry.sol";
import {TapeoutTestnetFactory} from "../contracts/TapeoutTestnetFactory.sol";
import {TapeoutTestnetDomainBinding} from "../contracts/TapeoutTestnetDomainBinding.sol";
import {TapekitL2ParityProcessor} from "../contracts/TapekitL2ParityProcessor.sol";
import {TapekitL2ParityTransistors} from "../contracts/TapekitL2ParityTransistors.sol";
import {TapekitL2ParityOpener} from "../contracts/TapekitL2ParityOpener.sol";

/// @notice Deploy TapeKit L2-fee-parity DeWEB stack on X Layer testnet (chain 1952).
/// @dev Same publish path as mainnet 196 (transistor mint, tapeout, paid open). Not production TapeOut bytecode.
contract DeployTestnet is Script {
    function run() external {
        vm.startBroadcast();

        TapeoutTestnetSiteRegistry siteReg = new TapeoutTestnetSiteRegistry();
        TapeoutTestnetFactory factory = new TapeoutTestnetFactory();
        TapekitL2ParityTransistors transistors = new TapekitL2ParityTransistors();
        TapekitL2ParityProcessor processor = new TapekitL2ParityProcessor(address(transistors));
        factory.registerCPU(address(processor));
        TapekitL2ParityOpener opener = new TapekitL2ParityOpener(address(siteReg), address(factory));
        siteReg.setOpener(address(opener));
        TapeoutTestnetDomainBinding binding = new TapeoutTestnetDomainBinding(address(opener));

        vm.stopBroadcast();

        console2.log("chainId", block.chainid);
        console2.log("deploymentMode", "tapekit-l2-parity-1952");
        console2.log("siteRegistry", address(siteReg));
        console2.log("factory", address(factory));
        console2.log("transistors", address(transistors));
        console2.log("processor", address(processor));
        console2.log("opener", address(opener));
        console2.log("domainBinding", address(binding));
        console2.log("monthlyFee", binding.monthlyFee());
        console2.log("openFee", opener.FEE());
        console2.log("tapeoutFee", processor.TAPEOUT_FEE());
    }
}