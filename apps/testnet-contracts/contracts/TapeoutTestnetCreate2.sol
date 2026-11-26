// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

library TapeoutTestnetCreate2 {
    function deploy(bytes memory bytecode, bytes32 salt) internal returns (address addr) {
        assembly {
            addr := create2(0, add(bytecode, 0x20), mload(bytecode), salt)
        }
        require(addr != address(0), "create2");
    }

    function computeAddress(bytes32 salt, bytes memory initCode) internal view returns (address) {
        bytes32 hash = keccak256(initCode);
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), salt, hash)))));
    }
}