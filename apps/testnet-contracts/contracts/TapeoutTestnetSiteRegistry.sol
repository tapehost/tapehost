// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ITapeoutContainerToken {
    function token() external view returns (uint256 chainId, address tokenContract, uint256 tokenId);
}

interface IERC721Owner {
    function ownerOf(uint256 id) external view returns (address);
}

/// @notice TapeKit-shaped SiteRegistry for X Layer testnet 1952 (SPEC §B.5 subset).
contract TapeoutTestnetSiteRegistry {
    address public opener;

    uint32 public constant CHUNK_MAX = 24_000;

    struct File {
        uint32 size;
        string contentType;
        bytes32 sha256Hash;
        bytes data;
        uint40 updatedAt;
        uint40 chunkCount;
    }

    mapping(address container => mapping(string path => File)) private files;
    mapping(address container => bool) public openedContainers;
    mapping(address container => string) public fallbackPath;
    mapping(address container => string[]) private pathList;
    mapping(address container => mapping(address op => uint40 until)) private operators;

    event FileSet(
        address indexed container,
        string path,
        uint32 size,
        bytes32 sha256Hash,
        string contentType
    );
    event FileRemoved(address indexed container, string path);
    event FallbackSet(address indexed container, string path);
    event OperatorSet(address indexed container, address operator, address setBy, uint40 until);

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

    function setOperator(address container, address op, uint256 ttl) external {
        require(_isHolder(container, msg.sender), "not owner");
        uint40 until = ttl == 0 ? 0 : uint40(block.timestamp + ttl);
        operators[container][op] = until;
        emit OperatorSet(container, op, msg.sender, until);
    }

    function putFile(
        address container,
        string calldata path,
        string calldata contentType,
        bytes32 sha256Hash,
        bytes calldata data
    ) external {
        _requireEditor(container, msg.sender);
        require(openedContainers[container], "container not opened");
        require(data.length > 0, "empty chunk");
        require(data.length <= CHUNK_MAX, "chunk too large");
        File storage f = files[container][path];
        bool existed = f.size > 0 || f.data.length > 0 || f.sha256Hash != bytes32(0);
        f.size = uint32(data.length);
        f.contentType = contentType;
        f.sha256Hash = sha256Hash;
        f.data = data;
        f.updatedAt = uint40(block.timestamp);
        f.chunkCount = 1;
        if (!existed) {
            pathList[container].push(path);
        }
        emit FileSet(container, path, f.size, sha256Hash, contentType);
    }

    function appendChunk(
        address container,
        string calldata path,
        uint256 expectIndex,
        bytes calldata data
    ) external {
        _requireEditor(container, msg.sender);
        require(openedContainers[container], "container not opened");
        require(data.length > 0 && data.length <= CHUNK_MAX, "chunk too large");
        File storage f = files[container][path];
        require(f.chunkCount > 0, "no file");
        require(expectIndex == f.chunkCount, "bad index");
        uint256 nextLen = f.data.length + data.length;
        require(nextLen <= 8_400_000, "file too large");
        f.data = bytes.concat(f.data, data);
        f.size = uint32(nextLen);
        f.updatedAt = uint40(block.timestamp);
        f.chunkCount++;
        emit FileSet(container, path, f.size, f.sha256Hash, f.contentType);
    }

    function removeFile(address container, string calldata path) external {
        _requireEditor(container, msg.sender);
        delete files[container][path];
        _removePath(container, path);
        emit FileRemoved(container, path);
    }

    function setFallback(address container, string calldata path) external {
        _requireEditor(container, msg.sender);
        require(openedContainers[container], "container not opened");
        fallbackPath[container] = path;
        emit FallbackSet(container, path);
    }

    function read(address container, string calldata path) external view returns (bytes memory) {
        File storage f = files[container][path];
        require(f.chunkCount > 0, "NoSuchFile");
        return f.data;
    }

    function readRange(address container, string calldata path, uint256 offset, uint256 len)
        external
        view
        returns (bytes memory)
    {
        bytes memory data = files[container][path].data;
        if (offset >= data.length) {
            return "";
        }
        uint256 end = offset + len;
        if (end > data.length) {
            end = data.length;
        }
        bytes memory out = new bytes(end - offset);
        for (uint256 i = offset; i < end; ++i) {
            out[i - offset] = data[i];
        }
        return out;
    }

    function fileInfo(address container, string calldata path)
        external
        view
        returns (uint32 size, string memory contentType, bytes32 sha256Hash, uint40 updatedAt, uint256 chunkCount)
    {
        File storage f = files[container][path];
        if (f.size == 0 && f.data.length == 0 && f.sha256Hash == bytes32(0)) {
            return (0, "", bytes32(0), 0, 0);
        }
        uint40 chunks = f.chunkCount;
        if (chunks == 0) {
            chunks = 1;
        }
        return (f.size, f.contentType, f.sha256Hash, f.updatedAt, chunks);
    }

    function pathCount(address container) external view returns (uint256) {
        return pathList[container].length;
    }

    function pathsRange(address container, uint256 from, uint256 n) external view returns (string[] memory out) {
        string[] storage list = pathList[container];
        if (from >= list.length) {
            return new string[](0);
        }
        uint256 end = from + n;
        if (end > list.length) {
            end = list.length;
        }
        uint256 count = end - from;
        out = new string[](count);
        for (uint256 i = 0; i < count; ++i) {
            out[i] = list[from + i];
        }
    }

    function _removePath(address container, string calldata path) internal {
        string[] storage list = pathList[container];
        for (uint256 i = 0; i < list.length; ++i) {
            if (keccak256(bytes(list[i])) == keccak256(bytes(path))) {
                list[i] = list[list.length - 1];
                list.pop();
                break;
            }
        }
    }

    function _requireEditor(address container, address account) internal view {
        if (_isHolder(container, account)) {
            return;
        }
        if (operators[container][account] > uint40(block.timestamp)) {
            return;
        }
        revert("not editor");
    }

    function _isHolder(address container, address account) internal view returns (bool) {
        return _holder(container) == account;
    }

    function _holder(address container) internal view returns (address) {
        (uint256 cid, address proc, uint256 tid) = ITapeoutContainerToken(container).token();
        require(cid == block.chainid, "chain");
        return IERC721Owner(proc).ownerOf(tid);
    }
}