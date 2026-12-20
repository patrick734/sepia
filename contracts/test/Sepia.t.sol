// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {IV4Quoter} from "@uniswap/v4-periphery/src/interfaces/IV4Quoter.sol";

import {SepiaLaunchpad} from "../src/SepiaLaunchpad.sol";
import {SepiaRouter} from "../src/SepiaRouter.sol";

/// Tries the things the hook must refuse: adding liquidity, exact-output swaps.
contract Intruder is IUnlockCallback {
    IPoolManager immutable pm;
    constructor(IPoolManager pm_) { pm = pm_; }

    function addLiquidity(PoolKey memory key) external {
        pm.unlock(abi.encode(uint8(0), key));
    }

    function exactOutBuy(PoolKey memory key) external payable {
        pm.unlock(abi.encode(uint8(1), key));
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        (uint8 kind, PoolKey memory key) = abi.decode(data, (uint8, PoolKey));
        if (kind == 0) {
            pm.modifyLiquidity(key, ModifyLiquidityParams({tickLower: -887200, tickUpper: 887200, liquidityDelta: 1e18, salt: 0}), "");
        } else {
            pm.swap(key, SwapParams({zeroForOne: true, amountSpecified: 1e15, sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1}), "");
        }
        return "";
    }
}

contract SepiaTest is Test {
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    // Official Uniswap v4 on Ink mainnet (github.com/Uniswap/contracts deployments/57073.md), checked on chain.
    IPoolManager constant PM = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    IV4Quoter constant QUOTER = IV4Quoter(0x8928074CA1b241D8Ec02815881c1Af11E8bC5219);
    uint256 constant FORK_BLOCK = 64_282_227;

    uint160 constant FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG
        | Hooks.AFTER_SWAP_FLAG | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG | Hooks.AFTER_SWAP_RETURNS_DELTA_FLAG;

    SepiaLaunchpad pad;
    SepiaRouter router;
    address owner = makeAddr("sepia-owner");
    address treasury = makeAddr("sepia-treasury");
    address creator = makeAddr("sepia-creator");
    address alice = makeAddr("sepia-alice");
    address bob = makeAddr("sepia-bob");

    function cfg() internal pure returns (SepiaLaunchpad.Config memory) {
        return SepiaLaunchpad.Config({
            startTick: 203_000, // about 1.5 ETH starting market cap
            platformBps: 100,
            snipeBps: 5_000,
            snipeWindow: 60,
            launchFee: 0.001 ether,
            maxDevBuy: 1 ether,
            paused: false
        });
    }

    function setUp() public {
        vm.createSelectFork(vm.envString("INK_RPC_URL"), FORK_BLOCK);
        address hook = address(uint160(0x5e9100000000000000000000000000000000) << 14 | FLAGS);
        deployCodeTo("SepiaLaunchpad.sol:SepiaLaunchpad", abi.encode(PM, owner, treasury, cfg()), hook);
        pad = SepiaLaunchpad(payable(hook));
        router = new SepiaRouter(pad);
        vm.deal(creator, 10 ether);
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    function launch(uint16 buyTax, uint16 sellTax, uint256 value) internal returns (address token) {
        vm.prank(creator);
        token = pad.launch{value: value}(
            SepiaLaunchpad.LaunchParams({
                name: "Squid Ink",
                symbol: "SQUID",
                image: "ipfs://bafy-test",
                description: "test coin",
                buyTaxBps: buyTax,
                sellTaxBps: sellTax
            })
        );
    }

    function buy(address who, address token, uint256 eth) internal returns (uint256) {
        vm.prank(who);
        return router.buy{value: eth}(token, 0, who, block.timestamp);
    }

    function sell(address who, address token, uint256 amount) internal returns (uint256) {
        vm.startPrank(who);
        IERC20(token).approve(address(router), amount);
        uint256 out = router.sell(token, amount, 0, who, block.timestamp);
        vm.stopPrank();
        return out;
    }

    // ------------------------------------------------------------------ launch

    function test_launch_locksWholeSupplyInPool() public {
        address token = launch(300, 500, 0.001 ether);
        PoolKey memory key = pad.poolKey(token);

        (uint160 sqrtP, int24 tick,,) = PM.getSlot0(key.toId());
        assertEq(tick, 203_000);
        assertEq(sqrtP, TickMath.getSqrtPriceAtTick(203_000));
        // The pool starts exactly at the top of the position, so it holds only coins and buys move into it.
        (uint128 locked,,) =
            PM.getPositionInfo(key.toId(), address(pad), TickMath.minUsableTick(200), 203_000, bytes32(0));
        assertGt(locked, 0);

        uint256 inPool = IERC20(token).balanceOf(address(PM));
        uint256 dust = IERC20(token).balanceOf(pad.DEAD());
        assertEq(inPool + dust, pad.SUPPLY());
        assertLt(dust, 1e9, "only rounding dust leaves the pool");
        assertEq(IERC20(token).balanceOf(address(pad)), 0);
        assertEq(IERC20(token).balanceOf(creator), 0);

        assertEq(pad.owed(treasury), 0.001 ether, "launch fee");
        (address c, uint16 bt, uint16 st,,,,) = pad.coins(token);
        assertEq(c, creator);
        assertEq(bt, 300);
        assertEq(st, 500);
    }

    function test_launch_withDevBuy() public {
        address token = launch(300, 500, 0.001 ether + 0.5 ether);
        uint256 got = IERC20(token).balanceOf(creator);
        assertGt(got, 0);
        // 0.5 ETH into a ~1.5 ETH virtual pool buys roughly a quarter of the supply, never more.
        assertGt(got, 200_000_000e18);
        assertLt(got, 260_000_000e18);
        assertEq(pad.owed(treasury), 0.001 ether + 0.005 ether, "launch fee + 1% platform fee on the dev buy");
        assertEq(pad.owed(creator), 0, "no tax on the creator's own buy");
        assertEq(PM.balanceOf(address(pad), 0), pad.owed(treasury), "fees held as PoolManager ETH claims");
        assertEq(address(pad).balance, 0);
    }

    function test_launch_rejects() public {
        vm.expectRevert(SepiaLaunchpad.FeeTooLow.selector);
        launch(0, 0, 0);
        vm.expectRevert(SepiaLaunchpad.TaxTooHigh.selector);
        launch(1_001, 0, 0.001 ether);
        vm.expectRevert(SepiaLaunchpad.DevBuyTooLarge.selector);
        launch(0, 0, 0.001 ether + 1 ether + 1);

        SepiaLaunchpad.Config memory c = cfg();
        c.paused = true;
        vm.prank(owner);
        pad.setConfig(c);
        vm.expectRevert(SepiaLaunchpad.LaunchesPaused.selector);
        launch(0, 0, 0.001 ether);
    }

    function test_launch_twiceBySameCreator() public {
        address a = launch(0, 0, 0.001 ether);
        address b = launch(0, 0, 0.001 ether);
        assertTrue(a != b);
    }

    // ------------------------------------------------------------------ trading & fees

    function test_buyAfterWindow_paysPlatformAndTaxOnly() public {
        address token = launch(300, 500, 0.001 ether);
        vm.warp(block.timestamp + 61);
        uint256 before = pad.owed(treasury);

        uint256 got = buy(alice, token, 1 ether);
        assertGt(got, 0);
        assertEq(IERC20(token).balanceOf(alice), got);
        assertEq(pad.owed(treasury) - before, 0.01 ether, "1% platform");
        assertEq(pad.owed(creator), 0.03 ether, "3% buy tax");
        assertEq(alice.balance, 9 ether, "spent exactly 1 ETH");
    }

    function test_sell_taxTakenFromEthOut() public {
        address token = launch(300, 500, 0.001 ether);
        vm.warp(block.timestamp + 61);
        uint256 got = buy(alice, token, 1 ether);
        uint256 creatorBefore = pad.owed(creator);
        uint256 treasuryBefore = pad.owed(treasury);
        uint256 out = sell(alice, token, got);
        assertEq(alice.balance, 9 ether + out, "seller gets exactly what the router reports");
        assertEq(IERC20(token).balanceOf(alice), 0);

        uint256 creatorFee = pad.owed(creator) - creatorBefore;
        uint256 platformFee = pad.owed(treasury) - treasuryBefore;
        uint256 gross = out + creatorFee + platformFee;
        assertApproxEqAbs(creatorFee, gross * 500 / 10_000, 1);
        assertApproxEqAbs(platformFee, gross * 100 / 10_000, 1);
        // Round trip loses the fees on both sides (4% in, 6% out) and nothing else.
        assertApproxEqRel(gross, 0.96 ether, 0.001e18);
    }

    function test_antiSnipeFee_fallsToZero() public {
        uint256 t0 = block.timestamp;
        address token = launch(0, 0, 0.001 ether);
        (uint256 p, uint256 c, uint256 s) = pad.currentFees(token, true);
        assertEq(p, 100);
        assertEq(c, 0);
        assertEq(s, 5_000, "full anti-sniper fee at launch");

        vm.warp(t0 + 30);
        (,, s) = pad.currentFees(token, true);
        assertEq(s, 2_500, "half way through the window");

        uint256 before = pad.owed(treasury);
        buy(alice, token, 1 ether);
        assertEq(pad.owed(treasury) - before, 0.26 ether, "1% platform + 25% anti-sniper");
        assertEq(pad.owed(creator), 0, "anti-sniper fee never goes to the creator");

        vm.warp(t0 + 60);
        (,, s) = pad.currentFees(token, true);
        assertEq(s, 0);
        (,, s) = pad.currentFees(token, false);
        assertEq(s, 0, "sells never pay it");
    }

    function set99() internal {
        SepiaLaunchpad.Config memory c = cfg();
        c.snipeBps = 9_900;
        vm.prank(owner);
        pad.setConfig(c);
    }

    function test_antiSnipe99_totalNeverPassesCap() public {
        set99();
        uint256 t0 = block.timestamp;
        address token = launch(1_000, 1_000, 0.001 ether); // max tax: anti-sniper trimmed to 88%
        (uint256 p, uint256 c, uint256 s) = pad.currentFees(token, true);
        assertEq(p + c + s, 9_900, "99% in total at the launch second");
        assertEq(s, 8_800);

        uint256 before = pad.owed(treasury);
        uint256 got = buy(alice, token, 1 ether);
        assertGt(got, 0, "a sniper still gets something, just very little");
        assertEq(pad.owed(treasury) - before, 0.89 ether, "1% platform + 88% anti-sniper");
        assertEq(pad.owed(creator), 0.1 ether);

        vm.warp(t0 + 30);
        (,, s) = pad.currentFees(token, true);
        assertEq(s, 4_950, "half of 99% halfway through");
        vm.warp(t0 + 60);
        (,, s) = pad.currentFees(token, true);
        assertEq(s, 0);
    }

    function test_antiSnipe99_noTax() public {
        set99();
        address token = launch(0, 0, 0.001 ether);
        (uint256 p, uint256 c, uint256 s) = pad.currentFees(token, true);
        assertEq(s, 9_800, "trimmed by the 1% platform fee");
        assertEq(p + c + s, 9_900);
        uint256 early = buy(alice, token, 0.5 ether);
        vm.warp(block.timestamp + 61);
        uint256 later = buy(bob, token, 0.5 ether);
        assertGt(later, early * 50, "waiting out the window is far cheaper");
    }

    function test_quoterMatchesRouter() public {
        address token = launch(300, 500, 0.001 ether);
        vm.warp(block.timestamp + 61);
        (uint256 quoted,) = QUOTER.quoteExactInputSingle(
            IV4Quoter.QuoteExactSingleParams({poolKey: pad.poolKey(token), zeroForOne: true, exactAmount: 0.3 ether, hookData: ""})
        );
        assertEq(buy(alice, token, 0.3 ether), quoted, "Uniswap's own quoter sees the same price, fees included");
    }

    function test_slippageAndDeadline() public {
        address token = launch(0, 0, 0.001 ether);
        vm.warp(block.timestamp + 61);
        vm.prank(alice);
        vm.expectRevert();
        router.buy{value: 0.1 ether}(token, type(uint256).max, alice, block.timestamp);
        vm.prank(alice);
        vm.expectRevert(SepiaRouter.Expired.selector);
        router.buy{value: 0.1 ether}(token, 0, alice, block.timestamp - 1);
    }

    function test_priceRisesWithBuys() public {
        address token = launch(0, 0, 0.001 ether);
        vm.warp(block.timestamp + 61);
        uint256 first = buy(alice, token, 0.5 ether);
        uint256 second = buy(bob, token, 0.5 ether);
        assertLt(second, first);
    }

    function test_hugeBuyNeverEmptiesPool() public {
        address token = launch(0, 0, 0.001 ether);
        vm.warp(block.timestamp + 61);
        vm.deal(alice, 100_000 ether);
        uint256 got = buy(alice, token, 50_000 ether);
        assertLt(got, pad.SUPPLY());
        assertGt(IERC20(token).balanceOf(address(PM)), 0);
    }

    // ------------------------------------------------------------------ creator controls

    function test_taxesOnlyGoDown_onlyByCreator() public {
        address token = launch(300, 500, 0.001 ether);
        vm.prank(alice);
        vm.expectRevert(SepiaLaunchpad.NotCreator.selector);
        pad.lowerTaxes(token, 0, 0);

        vm.startPrank(creator);
        vm.expectRevert(SepiaLaunchpad.TaxCanOnlyGoDown.selector);
        pad.lowerTaxes(token, 301, 500);
        pad.lowerTaxes(token, 100, 0);
        vm.expectRevert(SepiaLaunchpad.TaxCanOnlyGoDown.selector);
        pad.lowerTaxes(token, 100, 1);
        vm.stopPrank();

        (, uint16 bt, uint16 st,,,,) = pad.coins(token);
        assertEq(bt, 100);
        assertEq(st, 0);
    }

    function test_setCreator_movesFutureTax() public {
        address token = launch(300, 0, 0.001 ether);
        vm.prank(creator);
        pad.setCreator(token, bob);
        vm.warp(block.timestamp + 61);
        buy(alice, token, 1 ether);
        assertEq(pad.owed(bob), 0.03 ether);
        assertEq(pad.owed(creator), 0);
    }

    function test_claim() public {
        address token = launch(300, 0, 0.001 ether);
        vm.warp(block.timestamp + 61);
        buy(alice, token, 1 ether);

        uint256 before = creator.balance;
        vm.prank(alice); // anyone can trigger; the ETH goes to the creator
        pad.claim(creator);
        assertEq(creator.balance - before, 0.03 ether);
        assertEq(pad.owed(creator), 0);
        vm.expectRevert(SepiaLaunchpad.NothingToClaim.selector);
        pad.claim(creator);

        pad.claim(treasury);
        assertEq(treasury.balance, 0.001 ether + 0.01 ether);
        assertEq(PM.balanceOf(address(pad), 0), 0, "every claim token paid out");
    }

    // ------------------------------------------------------------------ things the hook refuses

    function test_noOneCanAddLiquidity() public {
        address token = launch(0, 0, 0.001 ether);
        Intruder x = new Intruder(PM);
        PoolKey memory key = pad.poolKey(token);
        vm.expectRevert();
        x.addLiquidity(key);
    }

    function test_noOtherPoolsWithThisHook() public {
        address token = launch(0, 0, 0.001 ether);
        PoolKey memory key = pad.poolKey(token);
        key.tickSpacing = 60;
        vm.expectRevert();
        PM.initialize(key, TickMath.getSqrtPriceAtTick(0));
    }

    function test_exactOutputRefused() public {
        address token = launch(0, 0, 0.001 ether);
        Intruder x = new Intruder(PM);
        PoolKey memory key = pad.poolKey(token);
        vm.expectRevert();
        x.exactOutBuy(key);
    }

    function test_onlyPoolManagerCallsHooks() public {
        address token = launch(0, 0, 0.001 ether);
        PoolKey memory key = pad.poolKey(token);
        vm.expectRevert(SepiaLaunchpad.NotPoolManager.selector);
        pad.beforeSwap(alice, key, SwapParams({zeroForOne: true, amountSpecified: -1, sqrtPriceLimitX96: 0}), "");
        vm.expectRevert(SepiaLaunchpad.NotPoolManager.selector);
        pad.unlockCallback("");
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(pad).call{value: 1}("");
        assertFalse(ok, "stray ETH refused");
    }

    // ------------------------------------------------------------------ owner

    function test_configLimits() public {
        SepiaLaunchpad.Config memory c = cfg();
        c.platformBps = 201;
        vm.prank(owner);
        vm.expectRevert(SepiaLaunchpad.BadConfig.selector);
        pad.setConfig(c);

        c = cfg();
        c.snipeBps = 9_901;
        vm.prank(owner);
        vm.expectRevert(SepiaLaunchpad.BadConfig.selector);
        pad.setConfig(c);

        c = cfg();
        c.startTick = 203_001;
        vm.prank(owner);
        vm.expectRevert(SepiaLaunchpad.BadConfig.selector);
        pad.setConfig(c);

        vm.prank(alice);
        vm.expectRevert();
        pad.setConfig(cfg());
    }

    function test_configChangeLeavesLiveCoinsAlone() public {
        address token = launch(0, 0, 0.001 ether);
        SepiaLaunchpad.Config memory c = cfg();
        c.platformBps = 200;
        vm.prank(owner);
        pad.setConfig(c);
        (uint256 p,,) = pad.currentFees(token, true);
        assertEq(p, 100);
    }

    receive() external payable {}
}

contract SepiaFuzzTest is SepiaTest {
    /// Any mix of buys and sells: fees are booked exactly, the claim tokens always cover what is owed,
    /// and a round trip never returns more ETH than went in.
    function testFuzz_roundTrips(uint96 a, uint96 b, uint16 buyTax, uint16 sellTax, uint32 wait) public {
        buyTax = uint16(bound(buyTax, 0, 1_000));
        sellTax = uint16(bound(sellTax, 0, 1_000));
        uint256 ethA = bound(a, 1e9, 5 ether);
        uint256 ethB = bound(b, 1e9, 5 ether);
        address token = launch(buyTax, sellTax, 0.001 ether);
        vm.warp(block.timestamp + bound(wait, 0, 120));

        uint256 gotA = buy(alice, token, ethA);
        uint256 gotB = buy(bob, token, ethB);
        uint256 backA = sell(alice, token, gotA);
        uint256 backB = sell(bob, token, gotB);

        assertLe(backA + backB, ethA + ethB, "never more out than in");
        uint256 owedTotal = pad.owed(treasury) + pad.owed(creator);
        assertEq(PM.balanceOf(address(pad), 0), owedTotal, "claims cover what is owed");
        assertEq(IERC20(token).balanceOf(alice), 0);
        assertEq(IERC20(token).balanceOf(bob), 0);
    }
}
