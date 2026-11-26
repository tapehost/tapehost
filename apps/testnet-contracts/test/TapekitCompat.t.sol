// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TapeoutTestnetSiteRegistry} from "../contracts/TapeoutTestnetSiteRegistry.sol";
import {TapeoutTestnetFactory} from "../contracts/TapeoutTestnetFactory.sol";
import {TapeoutTestnetProcessor} from "../contracts/TapeoutTestnetProcessor.sol";
import {TapeoutTestnetOpener} from "../contracts/TapeoutTestnetOpener.sol";
import {TapeoutTestnetDomainBinding} from "../contracts/TapeoutTestnetDomainBinding.sol";

contract TapekitCompatTest is Test {
    TapeoutTestnetSiteRegistry registry;
    TapeoutTestnetFactory factory;
    TapeoutTestnetProcessor processor;
    TapeoutTestnetOpener opener;
    TapeoutTestnetDomainBinding binding;

    address holder = address(0xA11CE);
    address stranger = address(0xB0B);
    address operator = address(0x0B01);

    function setUp() public {
        registry = new TapeoutTestnetSiteRegistry();
        factory = new TapeoutTestnetFactory();
        processor = new TapeoutTestnetProcessor();
        factory.registerCPU(address(processor));
        opener = new TapeoutTestnetOpener(address(registry), address(factory));
        registry.setOpener(address(opener));
        binding = new TapeoutTestnetDomainBinding(address(opener));
        vm.deal(holder, 10 ether);
        vm.deal(stranger, 1 ether);
        vm.deal(operator, 1 ether);
    }

    function test_factoryCpuIndexAndCanonicalContainer() public {
        assertEq(factory.cpuCount(), 1);
        assertEq(factory.cpuAt(0), address(processor));
        assertTrue(factory.isCPU(address(processor)));

        vm.startPrank(holder);
        processor.mint();
        uint256 tokenId = 1;
        opener.open(address(processor), tokenId);
        address container = opener.accountOf(address(processor), tokenId);
        assertTrue(container.code.length > 0, "container deployed");
        assertEq(opener.accountOf(address(processor), tokenId), container);
        (uint256 c, address p, uint256 t) = _token(container);
        assertEq(c, block.chainid);
        assertEq(p, address(processor));
        assertEq(t, tokenId);

        string memory tapeName = string(abi.encodePacked(vm.toString(tokenId), ".2.0.tape"));
        uint256 fee = binding.monthlyFee();
        binding.bind{value: fee}(tapeName, container, 1);
        assertTrue(binding.isLive(tapeName, container));
        assertTrue(binding.isContainerLive(container));
        vm.stopPrank();
    }

    function test_operatorCannotBind() public {
        vm.startPrank(holder);
        processor.mint();
        opener.open(address(processor), 1);
        address container = opener.accountOf(address(processor), 1);
        registry.setOperator(container, operator, 3600);
        vm.stopPrank();
        uint256 fee = binding.monthlyFee();
        vm.prank(operator);
        vm.expectRevert(bytes("not holder"));
        binding.bind{value: fee}("1.2.0.tape", container, 1);
    }

    function test_unauthorizedBindFails() public {
        vm.startPrank(holder);
        processor.mint();
        opener.open(address(processor), 1);
        address container = opener.accountOf(address(processor), 1);
        vm.stopPrank();
        uint256 fee = binding.monthlyFee();
        vm.prank(stranger);
        vm.expectRevert(bytes("not holder"));
        binding.bind{value: fee}("1.2.0.tape", container, 1);
    }

    function test_siteRegistryPathsAndFileInfo() public {
        vm.startPrank(holder);
        processor.mint();
        opener.open(address(processor), 1);
        address container = opener.accountOf(address(processor), 1);
        bytes32 sha = keccak256(abi.encodePacked("hello"));
        registry.putFile(container, "/index.html", "text/html", sha, bytes("hello"));
        assertEq(registry.pathCount(container), 1);
        string[] memory paths = registry.pathsRange(container, 0, 10);
        assertEq(paths.length, 1);
        assertEq(paths[0], "/index.html");
        (uint32 size,, bytes32 gotSha, uint40 updatedAt, uint256 chunks) =
            registry.fileInfo(container, "/index.html");
        assertEq(size, 5);
        assertEq(gotSha, sha);
        assertTrue(updatedAt > 0);
        assertEq(chunks, 1);
        vm.stopPrank();
    }

    function _token(address container) internal view returns (uint256, address, uint256) {
        (bool ok, bytes memory data) =
            container.staticcall(abi.encodeWithSignature("token()"));
        require(ok, "token");
        return abi.decode(data, (uint256, address, uint256));
    }
}