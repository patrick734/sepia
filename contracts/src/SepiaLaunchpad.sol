// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency, CurrencyLibrary} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary, toBeforeSwapDelta} from "@uniswap/v4-core/src/types/BeforeSwapDelta.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {SafeCast} from "@uniswap/v4-core/src/libraries/SafeCast.sol";
import {LiquidityAmounts} from "@uniswap/v4-periphery/src/libraries/LiquidityAmounts.sol";

import {SepiaToken} from "./SepiaToken.sol";

/// @title SepiaLaunchpad
/// @notice Launches a coin straight into a Uniswap v4 ETH pool on Ink, in one transaction, and is that pool's hook.
///
/// Launch: mints a fixed-supply SepiaToken, opens an ETH/token pool at the configured starting price and adds the whole
/// supply as one-sided liquidity from that price upwards. The liquidity is owned by this contract, which has no way to
/// remove it, so it is locked for good. The creator may buy in the same transaction (the "dev buy").
///
/// Fees, all taken in ETH by this hook on every swap through the pool:
///   - platform fee: a small cut for the treasury, fixed per coin at launch;
///   - creator tax: a buy tax and a sell tax the creator chooses at launch (up to MAX_TAX_BPS each), which the creator
///     can lower later but never raise;
///   - anti-sniper fee: an extra fee on buys that starts at `snipeBps` (up to 99%) at launch and falls to zero over
///     `snipeWindow` seconds; the total fee on a buy is capped at 99%. It goes to the treasury, not the creator, so a
///     creator gains nothing by sniping their own coin.
/// Fees are held as the PoolManager's ETH claim tokens (ERC-6909), so taking a fee never moves ETH mid-swap and never
/// depends on how much ETH the PoolManager holds. `claim` turns them back into ETH. Only exact-input swaps are supported.
contract SepiaLaunchpad is IHooks, IUnlockCallback, Ownable2Step {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    // ---------------------------------------------------------------- constants

    uint256 public constant SUPPLY = 1_000_000_000e18;
    int24 public constant TICK_SPACING = 200;
    uint24 public constant LP_FEE = 0; // every fee is taken by the hook, in ETH
    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_TAX_BPS = 1_000; // 10% per side
    uint16 public constant MAX_PLATFORM_BPS = 200; // 2%
    uint16 public constant MAX_SNIPE_BPS = 9_900; // 99% at the launch second
    uint16 public constant MAX_TOTAL_FEE_BPS = 9_900; // platform + tax + anti-sniper never take more than 99% of a trade
    uint32 public constant MAX_SNIPE_WINDOW = 600; // 10 minutes
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 internal constant ETH_ID = 0; // ERC-6909 id of native ETH in the PoolManager
    uint8 internal constant ACTION_LAUNCH = 0;
    uint8 internal constant ACTION_CLAIM = 1;

    // ---------------------------------------------------------------- state

    IPoolManager public immutable poolManager;

    /// Launch settings set by the owner. A coin copies what it needs at launch, so later changes never touch live coins.
    struct Config {
        int24 startTick; // pool tick at launch = tokens per ETH; sets the starting market cap
        uint16 platformBps;
        uint16 snipeBps;
        uint32 snipeWindow; // seconds
        uint96 launchFee; // wei, paid to the treasury on launch
        uint96 maxDevBuy; // wei, the most a creator may buy in the launch transaction
        bool paused; // stops new launches only; trading never stops
    }

    struct Coin {
        address creator; // receives the creator tax; transferable by the creator
        uint16 buyTaxBps;
        uint16 sellTaxBps;
        uint16 platformBps;
        uint16 snipeBps;
        uint32 snipeWindow;
        uint40 launchedAt;
    }

    struct LaunchParams {
        string name;
        string symbol;
        string image; // URL (ipfs:// or https://); stored in the event only
        string description; // stored in the event only
        uint16 buyTaxBps;
        uint16 sellTaxBps;
    }

    Config public config;
    address public treasury;
    mapping(address token => Coin) public coins;
    mapping(address account => uint256) public owed; // ETH waiting to be claimed, held as PoolManager claim tokens
    mapping(address creator => uint256) public launchCount;

    // ---------------------------------------------------------------- events & errors

    event Launched(
        address indexed token,
        address indexed creator,
        PoolId indexed poolId,
        string name,
        string symbol,
        string image,
        string description,
        uint16 buyTaxBps,
        uint16 sellTaxBps,
        uint16 platformBps,
        uint16 snipeBps,
        uint32 snipeWindow,
        int24 startTick,
        uint256 devBuyEth,
        uint256 devBuyTokens
    );
    event Trade(
        address indexed token,
        address indexed sender,
        bool isBuy,
        uint256 ethAmount, // buys: ETH paid in total; sells: ETH received after fees
        uint256 tokenAmount,
        uint256 platformFee,
        uint256 creatorFee,
        uint160 sqrtPriceX96 // pool price after the trade
    );
    event TaxesLowered(address indexed token, uint16 buyTaxBps, uint16 sellTaxBps);
    event CreatorChanged(address indexed token, address indexed from, address indexed to);
    event Claimed(address indexed account, uint256 amount);
    event ConfigSet(Config config);
    event TreasurySet(address treasury);

    error NotPoolManager();
    error NotCreator();
    error UnknownCoin();
    error LaunchesPaused();
    error BadName();
    error BadSymbol();
    error TextTooLong();
    error TaxTooHigh();
    error TaxCanOnlyGoDown();
    error FeeTooLow();
    error DevBuyTooLarge();
    error BadConfig();
    error ZeroAddress();
    error ExactOutputNotSupported();
    error PoolsOnlyByLaunch();
    error LiquidityLocked();
    error NothingToClaim();
    error TransferFailed();
    error HookNotUsed();

    modifier onlyPoolManager() {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        _;
    }

    constructor(IPoolManager poolManager_, address owner_, address treasury_, Config memory config_) Ownable(owner_) {
        poolManager = poolManager_;
        // The deploy address must carry exactly these permission bits (mined with CREATE2).
        Hooks.validateHookPermissions(IHooks(address(this)), hookPermissions());
        _setTreasury(treasury_);
        _setConfig(config_);
    }

    function hookPermissions() public pure returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: true,
            afterInitialize: false,
            beforeAddLiquidity: true,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: true,
            afterSwap: true,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: true,
            afterSwapReturnDelta: true,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }

    // ---------------------------------------------------------------- launch

    /// @notice Create a coin and its pool. `msg.value` pays the launch fee; anything above it is the creator's dev buy.
    function launch(LaunchParams calldata p) external payable returns (address token) {
        Config memory cfg = config;
        if (cfg.paused) revert LaunchesPaused();
        _checkText(p);
        if (p.buyTaxBps > MAX_TAX_BPS || p.sellTaxBps > MAX_TAX_BPS) revert TaxTooHigh();
        if (msg.value < cfg.launchFee) revert FeeTooLow();
        uint256 devBuy = msg.value - cfg.launchFee;
        if (devBuy > cfg.maxDevBuy) revert DevBuyTooLarge();

        bytes32 salt = keccak256(abi.encode(msg.sender, launchCount[msg.sender]++));
        token = address(new SepiaToken{salt: salt}(p.name, p.symbol, SUPPLY, address(this)));

        coins[token] = Coin({
            creator: msg.sender,
            buyTaxBps: p.buyTaxBps,
            sellTaxBps: p.sellTaxBps,
            platformBps: cfg.platformBps,
            snipeBps: cfg.snipeBps,
            snipeWindow: cfg.snipeWindow,
            launchedAt: uint40(block.timestamp)
        });

        PoolKey memory key = poolKey(token);
        poolManager.initialize(key, TickMath.getSqrtPriceAtTick(cfg.startTick));

        // The dev buy pays the platform fee like any trade; no creator tax (it would go to the creator) and no
        // anti-sniper fee (nobody else can trade before it in this transaction).
        uint256 devFee = devBuy * cfg.platformBps / BPS;
        uint256 toTreasury = cfg.launchFee + devFee;
        _credit(treasury, toTreasury);

        (uint256 spent, uint256 bought) = abi.decode(
            poolManager.unlock(
                abi.encode(ACTION_LAUNCH, abi.encode(key, cfg.startTick, devBuy - devFee, msg.sender, toTreasury))
            ),
            (uint256, uint256)
        );

        // Rounding leaves a few wei of tokens outside the pool; send them to the dead address.
        uint256 dust = IERC20(token).balanceOf(address(this));
        if (dust > 0) IERC20(token).safeTransfer(DEAD, dust);

        uint256 refund = devBuy - devFee - spent;
        if (refund > 0) _send(msg.sender, refund);

        emit Launched(
            token,
            msg.sender,
            key.toId(),
            p.name,
            p.symbol,
            p.image,
            p.description,
            p.buyTaxBps,
            p.sellTaxBps,
            cfg.platformBps,
            cfg.snipeBps,
            cfg.snipeWindow,
            cfg.startTick,
            spent + devFee,
            bought
        );
    }

    /// @dev Called by the PoolManager during `launch` and `claim`.
    function unlockCallback(bytes calldata data) external onlyPoolManager returns (bytes memory) {
        (uint8 action, bytes memory args) = abi.decode(data, (uint8, bytes));
        if (action == ACTION_CLAIM) {
            (address account, uint256 amount) = abi.decode(args, (address, uint256));
            poolManager.burn(address(this), ETH_ID, amount);
            poolManager.take(CurrencyLibrary.ADDRESS_ZERO, account, amount);
            return "";
        }
        return _launchInPool(args);
    }

    /// Adds the locked liquidity, books the launch fees as claim tokens and makes the dev buy.
    function _launchInPool(bytes memory args) internal returns (bytes memory) {
        (PoolKey memory key, int24 startTick, uint256 devBuy, address creator, uint256 toTreasury) =
            abi.decode(args, (PoolKey, int24, uint256, address, uint256));

        int24 tickLower = TickMath.minUsableTick(TICK_SPACING);
        uint128 liquidity = LiquidityAmounts.getLiquidityForAmount1(
            TickMath.getSqrtPriceAtTick(tickLower), TickMath.getSqrtPriceAtTick(startTick), SUPPLY
        );
        (BalanceDelta added,) = poolManager.modifyLiquidity(
            key,
            ModifyLiquidityParams({
                tickLower: tickLower,
                tickUpper: startTick,
                liquidityDelta: int256(uint256(liquidity)),
                salt: bytes32(0)
            }),
            ""
        );
        // tickUpper is the current tick, so the position holds only tokens.
        poolManager.sync(key.currency1);
        IERC20(Currency.unwrap(key.currency1)).safeTransfer(address(poolManager), uint256(uint128(-added.amount1())));
        poolManager.settle();

        if (toTreasury > 0) {
            poolManager.settle{value: toTreasury}();
            poolManager.mint(address(this), ETH_ID, toTreasury);
        }

        uint256 spent;
        uint256 bought;
        if (devBuy > 0) {
            // This contract is the hook, so the PoolManager skips the hook callbacks for this swap.
            BalanceDelta d = poolManager.swap(
                key,
                SwapParams({zeroForOne: true, amountSpecified: -int256(devBuy), sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1}),
                ""
            );
            spent = uint256(uint128(-d.amount0()));
            bought = uint256(uint128(d.amount1()));
            poolManager.settle{value: spent}();
            poolManager.take(key.currency1, creator, bought);
        }
        return abi.encode(spent, bought);
    }

    // ---------------------------------------------------------------- hook callbacks

    function beforeInitialize(address, PoolKey calldata, uint160) external view onlyPoolManager returns (bytes4) {
        revert PoolsOnlyByLaunch(); // our own initialize skips this call
    }

    function beforeAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        view
        onlyPoolManager
        returns (bytes4)
    {
        revert LiquidityLocked(); // only the launch adds liquidity, and that call skips the hook
    }

    function beforeSwap(address, PoolKey calldata key, SwapParams calldata params, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, BeforeSwapDelta, uint24)
    {
        Coin memory c = _coin(key);
        if (params.amountSpecified >= 0) revert ExactOutputNotSupported();
        if (!params.zeroForOne) return (IHooks.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, 0);

        // Buy: ETH is the input, so take the fee out of it before the swap.
        (uint256 toPlatform, uint256 toCreator) = _fees(c, true, uint256(-params.amountSpecified));
        uint256 fee = toPlatform + toCreator;
        if (fee > 0) _collect(c, toPlatform, toCreator);
        return (IHooks.beforeSwap.selector, toBeforeSwapDelta(fee.toInt128(), 0), 0);
    }

    function afterSwap(address sender, PoolKey calldata key, SwapParams calldata params, BalanceDelta delta, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int128)
    {
        Coin memory c = _coin(key);
        address token = Currency.unwrap(key.currency1);
        (uint160 sqrtPriceX96,,,) = poolManager.getSlot0(key.toId());

        if (params.zeroForOne) {
            uint256 paid = uint256(-params.amountSpecified);
            (uint256 p, uint256 cr) = _fees(c, true, paid);
            emit Trade(token, sender, true, paid, uint256(uint128(delta.amount1())), p, cr, sqrtPriceX96);
            return (IHooks.afterSwap.selector, 0);
        }

        // Sell: ETH is the output, so take the fee out of what the seller receives.
        uint256 ethOut = uint256(uint128(delta.amount0()));
        (uint256 toPlatform, uint256 toCreator) = _fees(c, false, ethOut);
        uint256 fee = toPlatform + toCreator;
        if (fee > 0) _collect(c, toPlatform, toCreator);
        emit Trade(
            token, sender, false, ethOut - fee, uint256(uint128(-delta.amount1())), toPlatform, toCreator, sqrtPriceX96
        );
        return (IHooks.afterSwap.selector, fee.toInt128());
    }

    // ---------------------------------------------------------------- creator & claims

    /// @notice Lower a coin's taxes. Taxes can never be raised.
    function lowerTaxes(address token, uint16 buyTaxBps, uint16 sellTaxBps) external {
        Coin storage c = coins[token];
        if (msg.sender != c.creator) revert NotCreator();
        if (buyTaxBps > c.buyTaxBps || sellTaxBps > c.sellTaxBps) revert TaxCanOnlyGoDown();
        c.buyTaxBps = buyTaxBps;
        c.sellTaxBps = sellTaxBps;
        emit TaxesLowered(token, buyTaxBps, sellTaxBps);
    }

    /// @notice Hand a coin's creator role (and its future tax) to another address.
    function setCreator(address token, address to) external {
        Coin storage c = coins[token];
        if (msg.sender != c.creator) revert NotCreator();
        if (to == address(0)) revert ZeroAddress();
        c.creator = to;
        emit CreatorChanged(token, msg.sender, to);
    }

    /// @notice Pay out the ETH `account` has earned. Anyone may call it; the ETH always goes to `account`.
    function claim(address account) external {
        uint256 amount = owed[account];
        if (amount == 0) revert NothingToClaim();
        owed[account] = 0;
        poolManager.unlock(abi.encode(ACTION_CLAIM, abi.encode(account, amount)));
        emit Claimed(account, amount);
    }

    // ---------------------------------------------------------------- owner

    function setConfig(Config calldata c) external onlyOwner {
        _setConfig(c);
    }

    function setTreasury(address t) external onlyOwner {
        _setTreasury(t);
    }

    // ---------------------------------------------------------------- views

    function poolKey(address token) public view returns (PoolKey memory) {
        return PoolKey({
            currency0: CurrencyLibrary.ADDRESS_ZERO,
            currency1: Currency.wrap(token),
            fee: LP_FEE,
            tickSpacing: TICK_SPACING,
            hooks: IHooks(address(this))
        });
    }

    /// @notice The fee rates a trade would pay right now, in basis points.
    function currentFees(address token, bool isBuy)
        external
        view
        returns (uint256 platformBps, uint256 creatorBps, uint256 snipeBps)
    {
        Coin memory c = coins[token];
        if (c.creator == address(0)) revert UnknownCoin();
        return (c.platformBps, isBuy ? c.buyTaxBps : c.sellTaxBps, isBuy ? _snipeBps(c) : 0);
    }

    // ---------------------------------------------------------------- internal

    function _coin(PoolKey calldata key) internal view returns (Coin memory c) {
        c = coins[Currency.unwrap(key.currency1)];
        if (c.creator == address(0)) revert UnknownCoin();
    }

    /// The anti-sniper fee right now: falls linearly from `snipeBps` to zero over the window, and is trimmed so that
    /// platform fee + buy tax + anti-sniper fee never exceed MAX_TOTAL_FEE_BPS (a buy always gets something).
    function _snipeBps(Coin memory c) internal view returns (uint256) {
        uint256 elapsed = block.timestamp - c.launchedAt;
        if (elapsed >= c.snipeWindow) return 0;
        uint256 snipe = uint256(c.snipeBps) * (c.snipeWindow - elapsed) / c.snipeWindow;
        uint256 room = MAX_TOTAL_FEE_BPS - c.platformBps - c.buyTaxBps; // at most 200 + 1000, so never negative
        return snipe < room ? snipe : room;
    }

    /// @return toPlatform platform fee plus any anti-sniper fee; @return toCreator the creator tax.
    function _fees(Coin memory c, bool isBuy, uint256 amount)
        internal
        view
        returns (uint256 toPlatform, uint256 toCreator)
    {
        uint256 snipe = isBuy ? _snipeBps(c) : 0;
        toPlatform = amount * (c.platformBps + snipe) / BPS;
        toCreator = amount * (isBuy ? c.buyTaxBps : c.sellTaxBps) / BPS;
    }

    function _collect(Coin memory c, uint256 toPlatform, uint256 toCreator) internal {
        poolManager.mint(address(this), ETH_ID, toPlatform + toCreator);
        _credit(treasury, toPlatform);
        _credit(c.creator, toCreator);
    }

    function _credit(address account, uint256 amount) internal {
        if (amount > 0) owed[account] += amount;
    }

    function _send(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function _checkText(LaunchParams calldata p) internal pure {
        uint256 n = bytes(p.name).length;
        if (n == 0 || n > 32) revert BadName();
        n = bytes(p.symbol).length;
        if (n == 0 || n > 12) revert BadSymbol();
        if (bytes(p.image).length > 256 || bytes(p.description).length > 600) revert TextTooLong();
    }

    function _setConfig(Config memory c) internal {
        if (
            c.platformBps > MAX_PLATFORM_BPS || c.snipeBps > MAX_SNIPE_BPS || c.snipeWindow > MAX_SNIPE_WINDOW
                || (c.snipeBps > 0 && c.snipeWindow == 0) || c.startTick % TICK_SPACING != 0
                || c.startTick <= TickMath.minUsableTick(TICK_SPACING) || c.startTick > TickMath.maxUsableTick(TICK_SPACING)
        ) revert BadConfig();
        config = c;
        emit ConfigSet(c);
    }

    function _setTreasury(address t) internal {
        if (t == address(0)) revert ZeroAddress();
        treasury = t;
        emit TreasurySet(t);
    }

    // ---------------------------------------------------------------- unused hook callbacks

    function afterInitialize(address, PoolKey calldata, uint160, int24) external pure returns (bytes4) {
        revert HookNotUsed();
    }

    function afterAddLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, BalanceDelta, BalanceDelta, bytes calldata)
        external
        pure
        returns (bytes4, BalanceDelta)
    {
        revert HookNotUsed();
    }

    function beforeRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        revert HookNotUsed();
    }

    function afterRemoveLiquidity(address, PoolKey calldata, ModifyLiquidityParams calldata, BalanceDelta, BalanceDelta, bytes calldata)
        external
        pure
        returns (bytes4, BalanceDelta)
    {
        revert HookNotUsed();
    }

    function beforeDonate(address, PoolKey calldata, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        revert HookNotUsed();
    }

    function afterDonate(address, PoolKey calldata, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        revert HookNotUsed();
    }
}
