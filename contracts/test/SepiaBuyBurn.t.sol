// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";

import {SepiaLaunchpad} from "../src/SepiaLaunchpad.sol";
import {SepiaRouter} from "../src/SepiaRouter.sol";
import {SepiaBuyBurn} from "../src/SepiaBuyBurn.sol";

contract Stray is ERC20 {
    constructor(address to) ERC20("Stray", "STRAY") {
        _mint(to, 1e18);
    }
}

contract SepiaBuyBurnTest is Test {
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    uint256 constant FORK_BLOCK = 64_282_227;
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;

    uint160 constant FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG
        | Hooks.AFTER_SWAP_FLAG | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;

    SepiaLaunchpad pad;
    SepiaRouter router;
    SepiaBuyBurn bb;
    address owner = makeAddr("owner");
    address wallet = makeAddr("team-wallet");
    address team = makeAddr("lnch-creator");
    address creator = makeAddr("creator");
    address alice = makeAddr("alice");
    address keeper = makeAddr("keeper");

    function setUp() public {
        vm.createSelectFork(vm.envString("INK_RPC_URL"), FORK_BLOCK);
        address hook = address(uint160(0x5e9100000000000000000000000000000000) << 14 | FLAGS);
        SepiaLaunchpad.Config memory c = SepiaLaunchpad.Config({
            startTick: 196_200,
            platformBps: 100,
            snipeBps: 9_900,
            snipeWindow: 60,
            launchFee: 0.001 ether,
            maxDevBuy: 1 ether,
            paused: false
        });
        deployCodeTo("SepiaLaunchpad.sol:SepiaLaunchpad", abi.encode(PM, owner, makeAddr("old-treasury"), c), hook);
        pad = SepiaLaunchpad(payable(hook));
        router = new SepiaRouter(pad);
        bb = new SepiaBuyBurn(pad, owner, wallet, 5_000);
        vm.prank(owner);
        pad.setTreasury(address(bb));
        vm.deal(team, 10 ether);
        vm.deal(creator, 10 ether);
        vm.deal(alice, 100 ether);
    }

    function launch(address who, string memory symbol, uint16 tax) internal returns (address token) {
        vm.prank(who);
        token = pad.launch{value: 0.001 ether}(
            SepiaLaunchpad.LaunchParams({
                name: symbol, symbol: symbol, image: "", description: "", buyTaxBps: tax, sellTaxBps: tax
            })
        );
    }

    function buy(address token, uint256 eth) internal returns (uint256) {
        vm.prank(alice);
        return router.buy{value: eth}(token, 0, alice, block.timestamp);
    }

    function sqrtPrice(address token) internal view returns (uint160 p) {
        (p,,,) = PM.getSlot0(pad.poolKey(token).toId());
    }

    /// A platform token past its anti-sniper window, plus some trading on another coin to earn fees.
    function ready() internal returns (address lnch) {
        lnch = launch(team, "LNCH", 0);
        address other = launch(creator, "OTHER", 300);
        vm.warp(block.timestamp + 61);
        buy(other, 5 ether);
        vm.prank(owner);
        bb.setToken(lnch);
    }

    // ---------------------------------------------------------------- revenue

    function test_feesAndLaunchFeesAreSplit() public {
        address other = launch(creator, "OTHER", 300);
        vm.warp(block.timestamp + 61);
        buy(other, 2 ether);
        // launch fee 0.001 + 1% of 2 ETH
        uint256 expected = 0.001 ether + 0.02 ether;
        assertEq(bb.unharvested(), expected);
        assertEq(bb.harvest(), expected);
        assertEq(bb.toBurn(), expected / 2);
        assertEq(bb.toTreasury(), expected - expected / 2);
        assertEq(bb.totalRevenue(), expected);
        assertEq(bb.unharvested(), 0);
    }

    function test_plainEthSentHereIsRevenue() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(bb).call{value: 1 ether}("");
        assertTrue(ok);
        bb.harvest();
        assertEq(bb.toBurn(), 0.5 ether);
        assertEq(bb.toTreasury(), 0.5 ether);
    }

    function test_payTreasury() public {
        launch(creator, "OTHER", 300);
        bb.payTreasury();
        assertEq(wallet.balance, 0.0005 ether);
        assertEq(bb.toTreasury(), 0);
        vm.expectRevert(SepiaBuyBurn.Nothing.selector);
        bb.payTreasury();
    }

    // ---------------------------------------------------------------- buyback

    function test_waitsUntilTokenIsSet() public {
        launch(creator, "OTHER", 300);
        assertEq(bb.nextBuy(), 0);
        vm.expectRevert(SepiaBuyBurn.NotTradable.selector);
        bb.buyAndBurn();
        bb.harvest();
        assertEq(bb.toBurn(), 0.0005 ether); // the burn share waits here
    }

    function test_notDuringAntiSniperWindow() public {
        address lnch = launch(team, "LNCH", 0);
        vm.prank(owner);
        bb.setToken(lnch);
        assertEq(bb.nextBuy(), 0);
        vm.expectRevert(SepiaBuyBurn.TooEarly.selector);
        bb.buyAndBurn();
    }

    function test_buysAndBurns() public {
        address lnch = ready();
        uint256 deadBefore = IERC20(lnch).balanceOf(DEAD);
        uint256 quoted = bb.nextBuy();
        assertGt(quoted, 0);
        vm.prank(keeper);
        (uint256 spent, uint256 bought) = bb.buyAndBurn();
        assertEq(spent, quoted);
        assertGt(bought, 0);
        assertEq(IERC20(lnch).balanceOf(DEAD) - deadBefore, bought);
        assertEq(IERC20(lnch).balanceOf(address(bb)), 0);
        assertEq(bb.totalBurned(), bought);
        assertEq(bb.totalSpent(), spent);
        assertEq(keeper.balance, 0); // the caller gets nothing and pays only gas
    }

    function test_eachRunMovesPriceAtMostAboutOnePercent() public {
        address lnch = ready();
        vm.deal(address(this), 40 ether);
        (bool ok,) = address(bb).call{value: 40 ether}("");
        assertTrue(ok);
        uint160 before = sqrtPrice(lnch);
        (uint256 spent,) = bb.buyAndBurn();
        uint160 afterRun = sqrtPrice(lnch);
        assertGe(afterRun, uint160(uint256(before) * 10_000 / 10_050)); // stopped at the limit
        // price (ETH per token) = 1 / sqrtPrice^2, so it rose by at most ~1%
        uint256 rise = (uint256(before) * uint256(before) / afterRun) * 1e6 / afterRun;
        assertLe(rise, 1_010_025);
        assertGt(rise, 1_009_000); // and the run did use the whole step
        assertGt(bb.toBurn(), 0); // the rest waits for the next run
        assertLt(spent, 20 ether);
    }

    function test_runsUntilAllSpent() public {
        address lnch = ready();
        uint256 deadBefore = IERC20(lnch).balanceOf(DEAD); // launch rounding dust
        vm.deal(address(this), 3 ether);
        (bool ok,) = address(bb).call{value: 3 ether}("");
        assertTrue(ok);
        for (uint256 i; i < 200 && (bb.toBurn() > 0 || bb.unharvested() > 0); i++) {
            if (bb.nextBuy() == 0) break;
            bb.buyAndBurn();
        }
        // Each buyback pays the 1% platform fee back here, so a dust tail is left to split again.
        assertLt(bb.toBurn(), 0.001 ether);
        assertGt(bb.totalBurned(), 0);
        assertEq(bb.totalBurned(), IERC20(lnch).balanceOf(DEAD) - deadBefore);
    }

    function test_creatorTaxStillApplies() public {
        address lnch = launch(team, "LNCH", 200);
        vm.warp(block.timestamp + 61);
        vm.prank(owner);
        bb.setToken(lnch);
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(bb).call{value: 1 ether}("");
        assertTrue(ok);
        (uint256 spent,) = bb.buyAndBurn();
        assertEq(pad.owed(team), spent * 200 / 10_000);
    }

    function test_burnHeldAndSweep() public {
        address lnch = ready();
        uint256 got = buy(lnch, 0.1 ether);
        uint256 deadBefore = IERC20(lnch).balanceOf(DEAD);
        vm.prank(alice);
        IERC20(lnch).transfer(address(bb), got);
        bb.burnHeld();
        assertEq(IERC20(lnch).balanceOf(DEAD) - deadBefore, got);
        assertEq(bb.totalBurned(), got);

        vm.expectRevert(SepiaBuyBurn.NotTradable.selector);
        bb.sweep(IERC20(lnch));
        Stray s = new Stray(address(bb));
        bb.sweep(s);
        assertEq(s.balanceOf(wallet), 1e18);
    }

    // ---------------------------------------------------------------- owner

    function test_setTokenRules() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        vm.prank(alice);
        bb.setToken(address(1));

        address stray = address(new Stray(alice));
        vm.prank(owner);
        vm.expectRevert(SepiaBuyBurn.NotACoin.selector);
        bb.setToken(stray);

        address lnch = launch(team, "LNCH", 0);
        vm.startPrank(owner);
        bb.setToken(lnch);
        vm.expectRevert(SepiaBuyBurn.AlreadySet.selector);
        bb.setToken(lnch);
        vm.stopPrank();
    }

    function test_setBurnShareSplitsEarlierRevenueAtOldShare() public {
        launch(creator, "OTHER", 300); // 0.001 ETH launch fee, not yet harvested
        vm.prank(owner);
        bb.setBurnShare(10_000);
        assertEq(bb.toBurn(), 0.0005 ether);
        launch(creator, "TWO", 300);
        bb.harvest();
        assertEq(bb.toBurn(), 0.0015 ether);

        vm.prank(owner);
        vm.expectRevert(SepiaBuyBurn.BadShare.selector);
        bb.setBurnShare(10_001);
    }

    function test_cannotRenounce() public {
        vm.prank(owner);
        vm.expectRevert(SepiaBuyBurn.CannotRenounce.selector);
        bb.renounceOwnership();
    }

    function test_unlockCallbackOnlyFromPoolManager() public {
        vm.expectRevert(SepiaBuyBurn.NotPoolManager.selector);
        bb.unlockCallback("");
    }
}
