// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";

import {SepiaLaunchpad} from "./SepiaLaunchpad.sol";

/// @title SepiaRouter
/// @notice Buys and sells Sepia coins against their Uniswap v4 pools, with a minimum-out and a deadline.
///         Holds nothing between calls. Coins also trade through Uniswap's own Universal Router (exact-input swaps).
contract SepiaRouter is IUnlockCallback {
    using SafeERC20 for IERC20;

    IPoolManager public immutable poolManager;
    SepiaLaunchpad public immutable launchpad;

    error NotPoolManager();
    error Expired();
    error TooLittleReceived(uint256 received, uint256 minimum);
    error ZeroAmount();
    error TransferFailed();

    struct Order {
        bool isBuy;
        address token;
        uint256 amountIn;
        address payer;
        address to;
    }

    constructor(SepiaLaunchpad launchpad_) {
        launchpad = launchpad_;
        poolManager = launchpad_.poolManager();
    }

    /// @notice Spend all of `msg.value` (fees included) on `token`, sending the coins to `to`.
    function buy(address token, uint256 minOut, address to, uint256 deadline) external payable returns (uint256 out) {
        if (block.timestamp > deadline) revert Expired();
        if (msg.value == 0) revert ZeroAmount();
        uint256 spent;
        (spent, out) = abi.decode(
            poolManager.unlock(abi.encode(Order(true, token, msg.value, msg.sender, to))), (uint256, uint256)
        );
        if (out < minOut) revert TooLittleReceived(out, minOut);
        if (msg.value > spent) _send(msg.sender, msg.value - spent);
    }

    /// @notice Sell `amountIn` of `token` (approve this router first), sending the ETH after fees to `to`.
    function sell(address token, uint256 amountIn, uint256 minEthOut, address to, uint256 deadline)
        external
        returns (uint256 out)
    {
        if (block.timestamp > deadline) revert Expired();
        if (amountIn == 0) revert ZeroAmount();
        (, out) = abi.decode(
            poolManager.unlock(abi.encode(Order(false, token, amountIn, msg.sender, to))), (uint256, uint256)
        );
        if (out < minEthOut) revert TooLittleReceived(out, minEthOut);
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        Order memory o = abi.decode(data, (Order));
        PoolKey memory key = launchpad.poolKey(o.token);

        BalanceDelta d = poolManager.swap(
            key,
            SwapParams({
                zeroForOne: o.isBuy,
                amountSpecified: -int256(o.amountIn),
                sqrtPriceLimitX96: o.isBuy ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            }),
            ""
        );

        uint256 spent;
        uint256 out;
        if (o.isBuy) {
            spent = uint256(uint128(-d.amount0()));
            out = uint256(uint128(d.amount1()));
            poolManager.settle{value: spent}();
            poolManager.take(key.currency1, o.to, out);
        } else {
            spent = uint256(uint128(-d.amount1()));
            out = uint256(uint128(d.amount0()));
            poolManager.sync(key.currency1);
            IERC20(o.token).safeTransferFrom(o.payer, address(poolManager), spent);
            poolManager.settle();
            if (out > 0) poolManager.take(key.currency0, o.to, out);
        }
        return abi.encode(spent, out);
    }

    function _send(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
