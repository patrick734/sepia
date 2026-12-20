// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";

import {SepiaLaunchpad} from "../src/SepiaLaunchpad.sol";
import {SepiaRouter} from "../src/SepiaRouter.sol";

/// Deploys SepiaLaunchpad (at a CREATE2 address carrying its hook permission bits) and SepiaRouter.
/// Every setting comes from the environment; see .env.example. Sign with a keystore:
///   forge script script/Deploy.s.sol --rpc-url ink --account <name> --sender <address> --broadcast
contract Deploy is Script {
    uint160 constant FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG
        | Hooks.AFTER_SWAP_FLAG | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;

    function run() external returns (SepiaLaunchpad pad, SepiaRouter router) {
        IPoolManager pm = IPoolManager(vm.envAddress("POOL_MANAGER"));
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        SepiaLaunchpad.Config memory cfg = SepiaLaunchpad.Config({
            startTick: int24(vm.envInt("START_TICK")),
            platformBps: uint16(vm.envUint("PLATFORM_BPS")),
            snipeBps: uint16(vm.envUint("SNIPE_BPS")),
            snipeWindow: uint32(vm.envUint("SNIPE_WINDOW_SECONDS")),
            launchFee: uint96(vm.envUint("LAUNCH_FEE_WEI")),
            maxDevBuy: uint96(vm.envUint("MAX_DEV_BUY_WEI")),
            paused: vm.envOr("START_PAUSED", false)
        });
        require(address(pm).code.length > 0, "POOL_MANAGER has no code on this chain");

        bytes memory initCode =
            abi.encodePacked(type(SepiaLaunchpad).creationCode, abi.encode(pm, owner, treasury, cfg));
        (bytes32 salt, address predicted) = mine(keccak256(initCode));
        console2.log("hook address", predicted);

        vm.startBroadcast();
        pad = new SepiaLaunchpad{salt: salt}(pm, owner, treasury, cfg);
        require(address(pad) == predicted, "hook address mismatch");
        router = new SepiaRouter(pad);
        vm.stopBroadcast();

        string memory o = "deployment";
        vm.serializeUint(o, "chainId", block.chainid);
        vm.serializeAddress(o, "poolManager", address(pm));
        vm.serializeAddress(o, "launchpad", address(pad));
        vm.serializeUint(o, "deployBlock", block.number);
        string memory json = vm.serializeAddress(o, "router", address(router));
        vm.writeJson(json, string.concat("./deployments/", vm.toString(block.chainid), ".json"));
        console2.log("launchpad", address(pad));
        console2.log("router", address(router));
    }

    /// Finds a salt whose CREATE2 address (via the standard deployer) has exactly FLAGS in its low 14 bits.
    function mine(bytes32 initCodeHash) internal pure returns (bytes32 salt, address addr) {
        for (uint256 i = 0; i < 1_000_000; i++) {
            salt = bytes32(i);
            addr = address(
                uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), CREATE2_FACTORY, salt, initCodeHash))))
            );
            if (uint160(addr) & Hooks.ALL_HOOK_MASK == FLAGS) return (salt, addr);
        }
        revert("no salt found");
    }
}
