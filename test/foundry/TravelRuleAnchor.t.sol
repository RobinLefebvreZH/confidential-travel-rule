// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.34;

import {Test} from "forge-std/Test.sol";
import {TravelRuleAnchor} from "../../contracts/TravelRuleAnchor.sol";

contract TravelRuleAnchorTest is Test {
    TravelRuleAnchor internal anchor;
    address internal owner = makeAddr("originator VASP");
    bytes32 internal constant TX = keccak256("synthetic transfer");
    bytes32 internal constant C = keccak256("synthetic commitment");

    function setUp() public {
        anchor = new TravelRuleAnchor(owner);
    }

    function test_OwnerAnchorsOncePerTransaction() public {
        vm.expectEmit(true, true, false, false);
        emit TravelRuleAnchor.Anchored(TX, C);
        vm.prank(owner);
        anchor.anchor(TX, C);
        assertEq(anchor.commitmentOf(TX), C);
        vm.prank(owner);
        vm.expectRevert(TravelRuleAnchor.AlreadyAnchored.selector);
        anchor.anchor(TX, keccak256("other"));
    }

    function test_RefusesOthersAndEmptyValues() public {
        vm.expectRevert(TravelRuleAnchor.OnlyOwner.selector);
        anchor.anchor(TX, C);
        vm.startPrank(owner);
        vm.expectRevert(TravelRuleAnchor.InvalidInput.selector);
        anchor.anchor(bytes32(0), C);
        vm.expectRevert(TravelRuleAnchor.InvalidInput.selector);
        anchor.anchor(TX, bytes32(0));
        vm.stopPrank();
        assertEq(anchor.commitmentOf(TX), bytes32(0));
    }

    function test_ZeroOwnerRefused() public {
        vm.expectRevert(TravelRuleAnchor.OnlyOwner.selector);
        new TravelRuleAnchor(address(0));
    }
}
