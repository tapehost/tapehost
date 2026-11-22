// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice DeWEB container stub: editor is the circuit holder at open time.
contract TapeoutTestnetContainer {
    address public immutable editor;

    constructor(address editor_) {
        editor = editor_;
    }
}