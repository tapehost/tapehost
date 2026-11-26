// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice TapeKit-compatible processor factory (SPEC §B.1).
contract TapeoutTestnetFactory {
    address[] private _cpus;
    mapping(address => bool) public isCPU;

    function registerCPU(address cpu) external {
        require(cpu != address(0) && !isCPU[cpu], "bad cpu");
        isCPU[cpu] = true;
        _cpus.push(cpu);
    }

    function cpuCount() external view returns (uint256) {
        return _cpus.length;
    }

    function cpuAt(uint256 i) external view returns (address) {
        require(i < _cpus.length, "cpu");
        return _cpus[i];
    }
}