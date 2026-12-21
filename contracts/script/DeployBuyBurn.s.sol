// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";

import {SepiaLaunchpad} from "../src/SepiaLaunchpad.sol";
import {SepiaBuyBurn} from "../src/SepiaBuyBurn.sol";

/// Deploys SepiaBuyBurn for an existing launchpad. It doesn't switch the launchpad over: its owner then calls
/// launchpad.setTreasury(<buy-burn address>). Settings come from the environment (LAUNCHPAD, OWNER, TEAM_WALLET,
/// BURN_SHARE_BPS); see .env.example. Sign with a keystore:
///   forge script script/DeployBuyBurn.s.sol --rpc-url ink --account <name> --sender <address> --broadcast
contract DeployBuyBurn is Script {
    function run() external returns (SepiaBuyBurn bb) {
        SepiaLaunchpad pad = SepiaLaunchpad(payable(vm.envAddress("LAUNCHPAD")));
        address owner = vm.envAddress("OWNER");
        address wallet = vm.envAddress("TEAM_WALLET");
        uint256 share = vm.envUint("BURN_SHARE_BPS");
        require(address(pad).code.length > 0, "LAUNCHPAD has no code on this chain");

        vm.startBroadcast();
        bb = new SepiaBuyBurn(pad, owner, wallet, share);
        vm.stopBroadcast();

        string memory o = "buyburn";
        vm.serializeUint(o, "chainId", block.chainid);
        vm.serializeAddress(o, "launchpad", address(pad));
        vm.serializeUint(o, "deployBlock", block.number);
        string memory json = vm.serializeAddress(o, "buyBurn", address(bb));
        vm.writeJson(json, string.concat("./deployments/", vm.toString(block.chainid), "-buyburn.json"));
        console2.log("buyBurn", address(bb));
    }
}
