// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Minimal contract wallet for fork tests (stand-in for customer smart account).
contract SmartAccountStub {
    address public immutable controller;

    constructor(address controller_) {
        controller = controller_;
    }

    function execute(address target, uint256 value, bytes calldata data) external payable returns (bytes memory) {
        require(msg.sender == controller, "not controller");
        (bool ok, bytes memory ret) = target.call{value: value}(data);
        require(ok, "execute failed");
        return ret;
    }

    receive() external payable {}
}