// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";

// Pinned X Layer mainnet (196) TapeKit SiteRegistry proxy — vendor/TapeKit/kernel/src/config.js
address constant SITE_REGISTRY = 0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6;
address constant REGISTRY_IMPL = 0xa85c4143d1D4A77f54b8e4ecC9E6D1418Afea45f;

/// @dev State-changing authorization tests run in Go (`operator_fork_test.go`) using Anvil impersonation.
/// Forge `vm.prank` against a remote X Layer fork returns spurious NotActivated reverts for SiteRegistry writes.
contract SiteRegistryOperatorForkTest is Test {
    function test_registryProxyImplementationPin() public {
        string memory rpc = vm.envOr("X_LAYER_MAINNET_RPC", string("https://rpc.xlayer.tech"));
        vm.createSelectFork(rpc);
        if (block.chainid != 196) {
            vm.skip(true);
            return;
        }
        bytes32 slot = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;
        address impl = address(uint160(uint256(vm.load(SITE_REGISTRY, slot))));
        assertEq(impl, REGISTRY_IMPL);
    }
}