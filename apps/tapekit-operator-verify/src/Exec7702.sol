// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Minimal EIP-7702 delegate: forwards calls when invoked via delegated EOA.
contract Exec7702 {
    address public controller;

    function initialize(address controller_) external {
        require(controller == address(0), "init");
        controller = controller_;
    }

    function execute(address target, bytes calldata data) external payable returns (bytes memory) {
        require(msg.sender == controller, "not controller");
        (bool ok, bytes memory ret) = target.call{value: msg.value}(data);
        require(ok, "call failed");
        return ret;
    }
}