// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title SepiaToken
/// @notice A plain ERC-20 with a fixed supply, minted once to the launchpad at creation.
///         No owner, no tax, no minting, no blacklist: every fee lives in the Uniswap v4 hook,
///         so the token itself behaves like any standard ERC-20 in wallets and routers.
contract SepiaToken is ERC20 {
    constructor(string memory name_, string memory symbol_, uint256 supply, address to) ERC20(name_, symbol_) {
        _mint(to, supply);
    }
}
