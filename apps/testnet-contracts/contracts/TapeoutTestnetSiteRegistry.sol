// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ITapeoutTestnetContainer {
    function editor() external view returns (address);
}

/// @notice Minimal SiteRegistry for X Layer testnet DeWEB practice (not TapeOut production bytecode).
contract TapeoutTestnetSiteRegistry {
    address public opener;

  /// @dev Matches TapeKit CHUNK_MAX so each putFile/appendChunk fits RPC tx size limits (~128 KiB).
    uint32 public constant CHUNK_MAX = 24_000;

    struct File {
        uint32 size;
        string contentType;
        bytes32 sha256Hash;
        bytes data;
        uint40 chunkCount;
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
        require(data.length > 0, "empty chunk");
        require(data.length <= CHUNK_MAX, "chunk too large");
        files[container][path] = File(uint32(data.length), contentType, sha256Hash, data, 1);
    }

    function appendChunk(
        address container,
        string calldata path,
        uint256 expectIndex,
        bytes calldata data
    ) external {
        require(openedContainers[container], "container not opened");
        require(ITapeoutTestnetContainer(container).editor() == msg.sender, "not editor");
        require(data.length > 0 && data.length <= CHUNK_MAX, "chunk too large");
        File storage f = files[container][path];
        require(f.chunkCount > 0, "no file");
        require(expectIndex == f.chunkCount, "bad index");
        uint256 nextLen = f.data.length + data.length;
        require(nextLen <= 8_400_000, "file too large");
        f.data = bytes.concat(f.data, data);
        f.size = uint32(nextLen);
        f.chunkCount++;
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
        uint40 chunks = f.chunkCount;
        if (chunks == 0) {
            chunks = 1;
        }
        return (f.size, f.contentType, f.sha256Hash, chunks, f.data.length);
    }
}