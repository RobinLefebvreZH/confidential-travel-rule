// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Robin Gregory Lefebvre. See NOTICE and TERMS.md.
pragma solidity 0.8.34;

/**
 * @title TravelRuleAnchor
 * @notice Links a transfer's transaction hash to the salted commitment of the travel rule message
 * that accompanied it. Only the commitment goes on-chain: without the secret salt, which travels
 * encrypted to the beneficiary institution, it reveals nothing about the message. An auditor
 * compares it with the beneficiary's signed receipt. Only the originator institution can anchor,
 * once per transaction. Not audited. Do not use with real data.
 */
contract TravelRuleAnchor {
    address public immutable OWNER;
    mapping(bytes32 txHash => bytes32 commitment) public commitmentOf;

    event Anchored(bytes32 indexed txHash, bytes32 indexed commitment);

    error OnlyOwner();
    error InvalidInput();
    error AlreadyAnchored();

    constructor(address owner) {
        if (owner == address(0)) revert OnlyOwner();
        OWNER = owner;
    }

    function anchor(bytes32 txHash, bytes32 commitment) external {
        if (msg.sender != OWNER) revert OnlyOwner();
        if (txHash == bytes32(0) || commitment == bytes32(0)) revert InvalidInput();
        if (commitmentOf[txHash] != bytes32(0)) revert AlreadyAnchored();
        commitmentOf[txHash] = commitment;
        emit Anchored(txHash, commitment);
    }
}
