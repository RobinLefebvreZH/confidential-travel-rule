// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.34;

import {Script, console} from "forge-std/Script.sol";
import {TravelRuleAnchor} from "../contracts/TravelRuleAnchor.sol";

/// @notice Sepolia deployment of TravelRuleAnchor. The broadcaster becomes the owner (the originator institution).
///   forge script script/Deploy.s.sol --rpc-url sepolia --account <name> --broadcast --slow \
///     --skip-simulation --with-gas-price 100000 --priority-gas-price 10000
contract Deploy is Script {
    function run() external {
        require(block.chainid == 11155111, "Sepolia only");
        vm.startBroadcast();
        TravelRuleAnchor anchor = new TravelRuleAnchor(msg.sender);
        vm.stopBroadcast();
        console.log("TravelRuleAnchor", address(anchor));
    }
}
