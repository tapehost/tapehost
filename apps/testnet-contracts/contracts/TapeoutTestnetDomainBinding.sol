// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ITapeoutContainerToken {
    function token() external view returns (uint256 chainId, address tokenContract, uint256 tokenId);
}

interface IERC721Owner {
    function ownerOf(uint256 id) external view returns (address);
}

/// @notice TapeKit-shaped DomainBinding for testnet (SPEC §B.6).
contract TapeoutTestnetDomainBinding {
    address public owner;
    address public opener;
    uint256 public monthlyFee;

  /// @dev nameHash => container => expiry (uint40 seconds)
    mapping(bytes32 => mapping(address => uint40)) private paidUntilName;
    mapping(address => uint40) private _containerPaidUntil;

    event Bound(bytes32 indexed domainHash, string domain, address indexed container, uint40 paidUntil, uint256 paid);
    event ContainerPaid(address indexed container, uint40 paidUntil);
    event Unbound(bytes32 indexed domainHash, address indexed container);
    event FeeChanged(uint256 monthlyFee);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor(address opener_) {
        owner = msg.sender;
        opener = opener_;
        monthlyFee = 100_000_000_000_000; // 0.0001 native token per 30-day month (verify on deploy; not assumed zero)
    }

    function setOpener(address opener_) external onlyOwner {
        opener = opener_;
    }

    function setMonthlyFee(uint256 fee) external onlyOwner {
        monthlyFee = fee;
        emit FeeChanged(fee);
    }

    function bind(string calldata name, address container, uint256 months) external payable {
        require(_hasDot(name), "name");
        require(bytes(name).length > 0, "empty");
        require(months >= 1 && months <= 120, "months");
        require(msg.sender == _holderOf(container), "not holder");
        uint256 required = monthlyFee * months;
        require(msg.value >= required, "fee");
        bytes32 nh = keccak256(bytes(name));
        uint40 cur = paidUntilName[nh][container];
        uint40 base = cur > uint40(block.timestamp) ? cur : uint40(block.timestamp);
        uint40 until = base + uint40(months * 30 days);
        paidUntilName[nh][container] = until;
        if (_containerPaidUntil[container] < until) {
            _containerPaidUntil[container] = until;
            emit ContainerPaid(container, until);
        }
        if (msg.value > required) {
            (bool ok,) = payable(msg.sender).call{value: msg.value - required}("");
            require(ok, "refund");
        }
        emit Bound(nh, name, container, until, required);
    }

    function syncContainer(string calldata name, address container) external {
        bytes32 nh = keccak256(bytes(name));
        uint40 u = paidUntilName[nh][container];
        if (u > _containerPaidUntil[container]) {
            _containerPaidUntil[container] = u;
            emit ContainerPaid(container, u);
        }
    }

    function unbind(string calldata name, address container) external {
        require(msg.sender == _holderOf(container), "not holder");
        bytes32 nh = keccak256(bytes(name));
        delete paidUntilName[nh][container];
        emit Unbound(nh, container);
    }

    function isLive(string calldata name, address container) external view returns (bool) {
        return paidUntilName[keccak256(bytes(name))][container] > uint40(block.timestamp);
    }

    function paidUntil(bytes32 nameHash, address container) external view returns (uint40) {
        return paidUntilName[nameHash][container];
    }

    function isContainerLive(address container) external view returns (bool) {
        return _containerPaidUntil[container] > uint40(block.timestamp);
    }

    function containerPaidUntil(address container) external view returns (uint40) {
        return _containerPaidUntil[container];
    }

    function _holderOf(address container) internal view returns (address) {
        (uint256 cid, address proc, uint256 tid) = ITapeoutContainerToken(container).token();
        require(cid == block.chainid, "chain");
        return IERC721Owner(proc).ownerOf(tid);
    }

    function _hasDot(string calldata name) internal pure returns (bool) {
        bytes memory b = bytes(name);
        for (uint256 i = 0; i < b.length; ++i) {
            if (b[i] == ".") {
                return true;
            }
        }
        return false;
    }
}