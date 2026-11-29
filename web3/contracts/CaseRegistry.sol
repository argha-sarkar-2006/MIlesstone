// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title CaseRegistry (INR rail: on-chain evidence protection + dispute notarization)
/// @notice Escrows on the INR rail are funded and paid out through a licensed payment provider
///         (Cashfree Sandbox). This contract never holds money. It gives those off-chain escrows a
///         tamper-evident public record:
///           - every evidence submission's Merkle root, kept as an append-only history per milestone;
///           - every dispute: opening (frozen amount), the ruling split, and the payout reference.
///         Amounts are in paise (integer minor units of INR). A ruling must split the frozen amount
///         exactly, and each step can happen once and only in order.
contract CaseRegistry is AccessControl, Pausable {
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    /// @notice Backend evidence relayer.
    bytes32 public constant EVIDENCE_ANCHOR_ROLE = keccak256("EVIDENCE_ANCHOR_ROLE");
    /// @notice Backend dispute recorder (automation relayer).
    bytes32 public constant RECORDER_ROLE = keccak256("RECORDER_ROLE");

    enum DisputeStatus { None, Open, Ruled, PaidOut }

    struct EvidenceAnchor {
        bytes32 merkleRoot;
        bytes32 manifestHash;
        uint32 attempt;
        uint64 anchoredAt;
    }

    struct Dispute {
        DisputeStatus status;
        uint64 openedAt;
        uint64 ruledAt;
        uint64 paidOutAt;
        uint256 frozenPaise;
        uint256 freelancerPaise;
        uint256 clientPaise;
        bytes32 reasonHash;
        bytes32 rulingHash;
        bytes32 payoutRefHash;
    }

    /// caseId = keccak256(off-chain escrow id); milestone = milestone index.
    mapping(bytes32 => mapping(uint32 => EvidenceAnchor[])) private _evidence;
    mapping(bytes32 => mapping(uint32 => Dispute)) public disputes;

    error EmptyRoot();
    error ZeroAmount();
    error WrongDisputeStatus();
    error AllocationMismatch();

    event EvidenceAnchored(bytes32 indexed caseId, uint32 indexed milestone, uint32 attempt, bytes32 merkleRoot, bytes32 manifestHash, uint256 index);
    event DisputeOpened(bytes32 indexed caseId, uint32 indexed milestone, uint256 frozenPaise, bytes32 reasonHash);
    event DisputeRuled(bytes32 indexed caseId, uint32 indexed milestone, uint256 freelancerPaise, uint256 clientPaise, bytes32 rulingHash);
    event PayoutRecorded(bytes32 indexed caseId, uint32 indexed milestone, bytes32 payoutRefHash);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    // ───────────────────────────── Evidence ─────────────────────────────

    /// @notice Append a submission's evidence Merkle root. Never overwrites: history is the point.
    function anchorEvidence(bytes32 caseId, uint32 milestone, uint32 attempt, bytes32 merkleRoot, bytes32 manifestHash)
        external
        onlyRole(EVIDENCE_ANCHOR_ROLE)
        whenNotPaused
    {
        if (merkleRoot == bytes32(0)) revert EmptyRoot();
        EvidenceAnchor[] storage list = _evidence[caseId][milestone];
        list.push(EvidenceAnchor(merkleRoot, manifestHash, attempt, uint64(block.timestamp)));
        emit EvidenceAnchored(caseId, milestone, attempt, merkleRoot, manifestHash, list.length - 1);
    }

    function evidenceCount(bytes32 caseId, uint32 milestone) external view returns (uint256) {
        return _evidence[caseId][milestone].length;
    }

    function evidenceAt(bytes32 caseId, uint32 milestone, uint256 i) external view returns (EvidenceAnchor memory) {
        return _evidence[caseId][milestone][i];
    }

    // ───────────────────────────── Disputes ─────────────────────────────

    function openDispute(bytes32 caseId, uint32 milestone, uint256 frozenPaise, bytes32 reasonHash)
        external
        onlyRole(RECORDER_ROLE)
        whenNotPaused
    {
        if (frozenPaise == 0) revert ZeroAmount();
        Dispute storage d = disputes[caseId][milestone];
        if (d.status != DisputeStatus.None) revert WrongDisputeStatus();
        d.status = DisputeStatus.Open;
        d.openedAt = uint64(block.timestamp);
        d.frozenPaise = frozenPaise;
        d.reasonHash = reasonHash;
        emit DisputeOpened(caseId, milestone, frozenPaise, reasonHash);
    }

    /// @notice Record the decided split. Must equal the frozen amount exactly; recorded once.
    function recordRuling(bytes32 caseId, uint32 milestone, uint256 freelancerPaise, uint256 clientPaise, bytes32 rulingHash)
        external
        onlyRole(RECORDER_ROLE)
        whenNotPaused
    {
        Dispute storage d = disputes[caseId][milestone];
        if (d.status != DisputeStatus.Open) revert WrongDisputeStatus();
        if (freelancerPaise > d.frozenPaise || clientPaise != d.frozenPaise - freelancerPaise) revert AllocationMismatch();
        d.status = DisputeStatus.Ruled;
        d.ruledAt = uint64(block.timestamp);
        d.freelancerPaise = freelancerPaise;
        d.clientPaise = clientPaise;
        d.rulingHash = rulingHash;
        emit DisputeRuled(caseId, milestone, freelancerPaise, clientPaise, rulingHash);
    }

    /// @notice Record the payment provider's settlement reference (hashed) after the payout executes.
    function recordPayout(bytes32 caseId, uint32 milestone, bytes32 payoutRefHash)
        external
        onlyRole(RECORDER_ROLE)
        whenNotPaused
    {
        Dispute storage d = disputes[caseId][milestone];
        if (d.status != DisputeStatus.Ruled) revert WrongDisputeStatus();
        d.status = DisputeStatus.PaidOut;
        d.paidOutAt = uint64(block.timestamp);
        d.payoutRefHash = payoutRefHash;
        emit PayoutRecorded(caseId, milestone, payoutRefHash);
    }
}
