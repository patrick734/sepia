// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {SqrtPriceMath} from "@uniswap/v4-core/src/libraries/SqrtPriceMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {SepiaLaunchpad} from "./SepiaLaunchpad.sol";

/// @title SepiaBuyBurn
/// @notice The launchpad's treasury. Everything the protocol earns lands here (the platform fee on every trade and
///         launch, and any ETH sent to it, such as swap fees). A fixed share of it buys the platform token in its own
///         pool and sends what it bought to the dead address, where no one can ever move it; the rest goes to the
///         treasury wallet.
///
///         The platform token is a coin of this launchpad, set once by the owner. Until it's set, the burn share waits
///         here. Anyone can run a buyback. Each run moves the price by at most about 1%, and what it doesn't spend
///         waits for the next run, so a large pile of fees is spent over several runs instead of all at once.
contract SepiaBuyBurn is IUnlockCallback, Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    uint256 public constant BPS = 10_000;
    /// @notice A run stops once the sqrt price has moved this far, which is about a 1% move in the price. That is less
    ///         than the 1% platform fee a trader pays on each side, so buying just before a run and selling just after
    ///         it loses money.
    uint256 public constant SQRT_PRICE_STEP = 10_050;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;

    SepiaLaunchpad public immutable launchpad;
    IPoolManager public immutable poolManager;

    address public treasury;
    /// @notice Share of revenue that buys and burns the platform token.
    uint256 public burnShareBps;
    /// @notice The platform token. Set once.
    address public token;
    /// @notice ETH waiting to buy the platform token.
    uint256 public toBurn;
    /// @notice ETH waiting for the treasury wallet.
    uint256 public toTreasury;

    uint256 public totalRevenue;
    uint256 public totalSpent;
    uint256 public totalBurned;

    event Revenue(uint256 amount, uint256 toBurn, uint256 toTreasury);
    event BoughtAndBurned(uint256 eth, uint256 tokens);
    event Burned(uint256 tokens);
    event TreasuryPaid(uint256 amount);
    event TokenSet(address token);
    event BurnShareSet(uint256 bps);
    event TreasurySet(address treasury);

    error AlreadySet();
    error NotACoin();
    error Nothing();
    error TooEarly();
    error NotTradable();
    error NotPoolManager();
    error BadShare();
    error ZeroAddress();
    error TransferFailed();
    error CannotRenounce();

    constructor(SepiaLaunchpad launchpad_, address owner_, address treasury_, uint256 burnShareBps_) Ownable(owner_) {
        if (treasury_ == address(0)) revert ZeroAddress();
        if (burnShareBps_ > BPS) revert BadShare();
        launchpad = launchpad_;
        poolManager = launchpad_.poolManager();
        treasury = treasury_;
        burnShareBps = burnShareBps_;
    }

    /// @dev ETH arrives from launchpad claims and from anyone paying fees here.
    receive() external payable {}

    // ---------------------------------------------------------------- anyone

    /// @notice Claims the protocol's fees from the launchpad and splits everything new. Anyone can call it.
    function harvest() external nonReentrant returns (uint256) {
        return _harvest();
    }

    /// @notice Harvests, then spends the burn share on the platform token (at most a ~1% price move) and burns it.
    function buyAndBurn() external nonReentrant returns (uint256 spent, uint256 bought) {
        _harvest();
        (uint256 spend, uint160 limit, PoolKey memory key) = _plan(toBurn);
        if (spend == 0) revert Nothing();
        (spent, bought) = abi.decode(poolManager.unlock(abi.encode(key, spend, limit)), (uint256, uint256));
        toBurn -= spent;
        totalSpent += spent;
        emit BoughtAndBurned(spent, bought);
        _burnHeld();
    }

    /// @notice Burns platform tokens that were sent here.
    function burnHeld() external nonReentrant {
        if (token == address(0)) revert NotTradable();
        _burnHeld();
    }

    /// @notice Sends the treasury wallet its share. Anyone can call it.
    function payTreasury() external nonReentrant {
        _harvest();
        uint256 amount = toTreasury;
        if (amount == 0) revert Nothing();
        toTreasury = 0;
        _send(treasury, amount);
        emit TreasuryPaid(amount);
    }

    /// @notice Sends any other token that lands here to the treasury wallet.
    function sweep(IERC20 coin) external nonReentrant {
        if (address(coin) == token) revert NotTradable();
        uint256 amount = coin.balanceOf(address(this));
        if (amount == 0) revert Nothing();
        coin.safeTransfer(treasury, amount);
    }

    // ---------------------------------------------------------------- views

    /// @notice What has been earned but not yet split: fees owed by the launchpad plus ETH sent here.
    function unharvested() public view returns (uint256) {
        return launchpad.owed(address(this)) + address(this).balance - toBurn - toTreasury;
    }

    /// @notice ETH the next buyback would spend right now (0 if the token isn't set or is still in its anti-sniper window).
    function nextBuy() external view returns (uint256 spend) {
        if (token == address(0)) return 0;
        (,, uint256 snipeBps) = launchpad.currentFees(token, true);
        if (snipeBps != 0) return 0;
        (spend,,) = _plan(toBurn + unharvested() * burnShareBps / BPS);
    }

    // ---------------------------------------------------------------- owner

    /// @notice Sets the platform token, once. It must be a coin of this launchpad.
    function setToken(address token_) external onlyOwner {
        if (token != address(0)) revert AlreadySet();
        (address creator,,,,,,) = launchpad.coins(token_);
        if (creator == address(0)) revert NotACoin();
        token = token_;
        emit TokenSet(token_);
    }

    /// @notice Changes the burn share for revenue from now on; everything earned so far is split at the old share first.
    function setBurnShare(uint256 bps) external onlyOwner nonReentrant {
        if (bps > BPS) revert BadShare();
        _harvest();
        burnShareBps = bps;
        emit BurnShareSet(bps);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasurySet(treasury_);
    }

    function renounceOwnership() public pure override {
        revert CannotRenounce();
    }

    // ---------------------------------------------------------------- pool

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        (PoolKey memory key, uint256 amountIn, uint160 limit) = abi.decode(data, (PoolKey, uint256, uint160));
        BalanceDelta d = poolManager.swap(
            key, SwapParams({zeroForOne: true, amountSpecified: -int256(amountIn), sqrtPriceLimitX96: limit}), ""
        );
        uint256 spent = uint256(uint128(-d.amount0()));
        uint256 out = uint256(uint128(d.amount1()));
        poolManager.settle{value: spent}();
        if (out > 0) poolManager.take(key.currency1, address(this), out);
        return abi.encode(spent, out);
    }

    // ---------------------------------------------------------------- internals

    function _harvest() internal returns (uint256 amount) {
        if (launchpad.owed(address(this)) > 0) launchpad.claim(address(this));
        amount = address(this).balance - toBurn - toTreasury;
        if (amount == 0) return 0;
        uint256 burnPart = amount * burnShareBps / BPS;
        toBurn += burnPart;
        toTreasury += amount - burnPart;
        totalRevenue += amount;
        emit Revenue(amount, burnPart, amount - burnPart);
    }

    /// How much of `available` one run spends, and the price it stops at. The pool holds a single position, from the
    /// lowest usable tick up to the launch price, so its liquidity is the same everywhere a buy can reach and the ETH
    /// that moves the price from `price` to `limit` is exact. That liquidity is read at the position's lower tick: until
    /// the first buy the price sits exactly on the position's upper edge, where the pool reports no active liquidity.
    /// The hook takes its fees out of the ETH first, so the run sends that much more.
    function _plan(uint256 available) internal view returns (uint256 spend, uint160 limit, PoolKey memory key) {
        address t = token;
        if (t == address(0)) revert NotTradable();
        if (available == 0) return (0, 0, key);
        (uint256 platformBps, uint256 creatorBps, uint256 snipeBps) = launchpad.currentFees(t, true);
        if (snipeBps != 0) revert TooEarly();
        key = launchpad.poolKey(t);
        PoolId id = key.toId();
        (uint160 price,,,) = poolManager.getSlot0(id);
        limit = uint160(uint256(price) * BPS / SQRT_PRICE_STEP);
        uint256 net = SqrtPriceMath.getAmount0Delta(limit, price, _liquidity(id), true);
        uint256 gross = net * BPS / (BPS - platformBps - creatorBps);
        spend = available < gross ? available : gross;
    }

    function _liquidity(PoolId id) internal view returns (uint128 liquidity) {
        (liquidity,) = poolManager.getTickLiquidity(id, TickMath.minUsableTick(launchpad.TICK_SPACING()));
    }

    function _burnHeld() internal {
        uint256 held = IERC20(token).balanceOf(address(this));
        if (held == 0) return;
        totalBurned += held;
        IERC20(token).safeTransfer(DEAD, held);
        emit Burned(held);
    }

    function _send(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
