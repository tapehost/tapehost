// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ITapeoutTestnetContainer {
    function editor() external view returns (address);
}

/// @notice Minimal SiteRegistry for X Layer testnet DeWEB practice (not TapeOut production bytecode).
contract TapeoutTestnetSiteRegistry {
    address public opener;

    struct File {
        uint32 size;
        string contentType;
        bytes32 sha256Hash;
        bytes data;
    }

    mapping(address container => mapping(string path => File)) private files;
    mapping(address container => bool) public openedContainers;
    mapping(address container => string) public fallbackPath;

    modifier onlyOpener() {
        require(msg.sender == opener, "not opener");
        _;
    }

    function setOpener(address o) external {
        require(opener == address(0), "opener set");
        opener = o;
    }

    function markOpened(address container) external onlyOpener {
        openedContainers[container] = true;
    }

    function isOpenedContainer(address container) external view returns (bool) {
        return openedContainers[container];
    }

    function putFile(
        address container,
        string calldata path,
        string calldata contentType,
        bytes32 sha256Hash,
        bytes calldata data
    ) external {
        require(openedContainers[container], "container not opened");
        require(ITapeoutTestnetContainer(container).editor() == msg.sender, "not editor");
        require(data.length <= 8_400_000, "file too large");
        files[container][path] = File(uint32(data.length), contentType, sha256Hash, data);
    }

    function appendChunk(address, string calldata, uint256, bytes calldata) external pure {
        revert("single-chunk files only");
    }

    function setFallback(address container, string calldata path) external {
        require(openedContainers[container], "container not opened");
        require(ITapeoutTestnetContainer(container).editor() == msg.sender, "not editor");
        fallbackPath[container] = path;
    }

    function read(address container, string calldata path) external view returns (bytes memory) {
        return files[container][path].data;
    }

    function fileInfo(address container, string calldata path)
        external
        view
        returns (uint32 size, string memory contentType, bytes32 sha256Hash, uint40 chunkCount, uint256 storedSize)
    {
        File storage f = files[container][path];
        if (f.size == 0 && f.data.length == 0 && f.sha256Hash == bytes32(0)) {
            return (0, "", bytes32(0), 0, 0);
        }
        return (f.size, f.contentType, f.sha256Hash, 1, f.size);
    }
}