// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IMilestoneEscrow} from "./interfaces/IMilestoneEscrow.sol";

/// @title EvidenceRegistry (workflow 3: evidence anchoring)
/// @notice Stores only hashes / Merkle roots of private evidence. Holds no ETH and cannot touch escrows.
contract EvidenceRegistry is AccessControl, Pausable {
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant EVIDENCE_ANCHOR_ROLE = keccak256("EVIDENCE_ANCHOR_ROLE");

    IMilestoneEscrow public immutable escrow;
    mapping(uint256 => mapping(uint256 => bytes32)) public evidenceRoots;

    error InvalidMilestone();

    event EvidenceAnchored(uint256 indexed id, uint256 indexed milestoneId, bytes32 root);

    constructor(address admin, IMilestoneEscrow escrow_) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        escrow = escrow_;
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    function anchorEvidence(uint256 id, uint256 milestoneId, bytes32 root) external onlyRole(EVIDENCE_ANCHOR_ROLE) whenNotPaused {
        if (milestoneId >= escrow.milestoneCount(id)) revert InvalidMilestone(); // also reverts for unknown escrow
        evidenceRoots[id][milestoneId] = root;
        emit EvidenceAnchored(id, milestoneId, root);
    }
}
