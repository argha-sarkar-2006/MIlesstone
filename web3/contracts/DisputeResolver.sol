// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IMilestoneEscrow, IDisputeResolver} from "./interfaces/IMilestoneEscrow.sol";

/// @title DisputeResolver (workflow 2: three-tier disputes)
/// @notice Holds no ETH. Decides contested splits, then asks the vault to pay them.
///           Tier 1  negotiation (offers / counteroffers, mutual settlement)
///           Tier 2  AI review   (advisory hash only)
///           Tier 3  arbiter EIP-712 ruling + SEPARATE settlement-signer authorization
contract DisputeResolver is IDisputeResolver, AccessControl, Pausable, ReentrancyGuard, EIP712 {
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");
    bytes32 public constant SETTLEMENT_SIGNER_ROLE = keccak256("SETTLEMENT_SIGNER_ROLE");
    bytes32 public constant AUTOMATION_ROLE = keccak256("AUTOMATION_ROLE");

    enum DisputeTier { None, Negotiation, Arbitration, Settled }
    enum ResolutionType { MutualSettlement, HumanArbitration, ObjectiveSilence, Refund }

    struct Dispute {
        DisputeTier tier;
        uint64 negotiationEnd;
        address offerBy;
        uint128 offerFreelancer;
        bool hasOffer;
        bool aiEligible;
        bytes32 aiReportHash;
        bytes32 rulingHash;
        ResolutionType resolution;
    }

    struct Ruling {
        uint256 escrowId;
        uint256 milestoneId;
        uint256 freelancerAmount;
        uint256 clientAmount;
        bytes32 rulingHash;
        uint256 nonce;
        uint256 deadline;
        ResolutionType resolutionType;
    }

    bytes32 private constant RULING_TYPEHASH = keccak256(
        "Ruling(uint256 escrowId,uint256 milestoneId,uint256 freelancerAmount,uint256 clientAmount,bytes32 rulingHash,uint256 nonce,uint256 deadline,uint8 resolutionType)"
    );
    bytes32 private constant AUTHORIZATION_TYPEHASH = keccak256("SettlementAuthorization(bytes32 rulingDigest)");

    IMilestoneEscrow public immutable escrow;
    uint64 public immutable negotiationWindow;

    mapping(uint256 => mapping(uint256 => Dispute)) public disputes;
    mapping(uint256 => bool) public usedNonces;

    error NotEscrow();
    error WrongEscrowStatus();
    error WrongMilestoneStatus();
    error NotParty();
    error WrongTier();
    error NegotiationOpen();
    error NegotiationClosed();
    error NoOffer();
    error OfferTooHigh();
    error CannotAcceptOwnOffer();
    error RulingMismatch();
    error AllocationMismatch();
    error NonceUsed();
    error RulingExpired();
    error WrongResolutionType();
    error InvalidSignature();
    error SignerNotAuthorized();
    error SameSigner();

    event DisputeOpened(uint256 indexed id, uint256 indexed milestoneId, DisputeTier tier);
    event OfferProposed(uint256 indexed id, uint256 indexed milestoneId, address indexed by, uint256 freelancerAmount, uint256 clientAmount);
    event AIReviewRecorded(uint256 indexed id, uint256 indexed milestoneId, bytes32 reportHash, bool eligible);
    event DisputeSettled(uint256 indexed id, uint256 indexed milestoneId, ResolutionType resolution, uint256 freelancerAmount, uint256 clientAmount, bytes32 rulingHash);

    constructor(address admin, IMilestoneEscrow escrow_, uint64 negotiationWindow_) EIP712("MilestoneLock", "1") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        escrow = escrow_;
        negotiationWindow = negotiationWindow_;
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    /// @inheritdoc IDisputeResolver
    function openDispute(uint256 id, uint256 milestoneId, bool direct) external {
        if (msg.sender != address(escrow)) revert NotEscrow();
        Dispute storage d = disputes[id][milestoneId];
        d.tier = direct ? DisputeTier.Arbitration : DisputeTier.Negotiation;
        if (!direct) d.negotiationEnd = uint64(block.timestamp) + negotiationWindow;
        emit DisputeOpened(id, milestoneId, d.tier);
    }

    // ───────────────────── Tier 1: negotiation ─────────────────────

    function proposeOffer(uint256 id, uint256 freelancerAmount) external whenNotPaused {
        (IMilestoneEscrow.Escrow memory e, uint256 frozen, Dispute storage d) = _disputed(id);
        if (msg.sender != e.client && msg.sender != e.freelancer) revert NotParty();
        if (d.tier != DisputeTier.Negotiation) revert WrongTier();
        if (block.timestamp > d.negotiationEnd) revert NegotiationClosed();
        if (freelancerAmount > frozen) revert OfferTooHigh();

        d.hasOffer = true;
        d.offerBy = msg.sender;
        d.offerFreelancer = uint128(freelancerAmount);
        emit OfferProposed(id, e.current, msg.sender, freelancerAmount, frozen - freelancerAmount);
    }

    function acceptOffer(uint256 id) external nonReentrant whenNotPaused {
        (IMilestoneEscrow.Escrow memory e, uint256 frozen, Dispute storage d) = _disputed(id);
        if (msg.sender != e.client && msg.sender != e.freelancer) revert NotParty();
        if (d.tier != DisputeTier.Negotiation) revert WrongTier();
        if (block.timestamp > d.negotiationEnd) revert NegotiationClosed();
        if (!d.hasOffer) revert NoOffer();
        if (msg.sender == d.offerBy) revert CannotAcceptOwnOffer();

        uint256 f = d.offerFreelancer;
        _settle(id, e.current, d, f, frozen - f, ResolutionType.MutualSettlement, bytes32(0));
    }

    // ───────────────────── Tier 2: AI review (advisory) ─────────────────────

    function recordAIReview(uint256 id, bytes32 reportHash, bool eligible) external onlyRole(AUTOMATION_ROLE) whenNotPaused {
        (IMilestoneEscrow.Escrow memory e,, Dispute storage d) = _disputed(id);
        if (d.tier != DisputeTier.Negotiation) revert WrongTier();
        if (block.timestamp <= d.negotiationEnd) revert NegotiationOpen();

        d.tier = DisputeTier.Arbitration;
        d.aiReportHash = reportHash;
        d.aiEligible = eligible;
        emit AIReviewRecorded(id, e.current, reportHash, eligible);
    }

    // ───────────────────── Tier 3: arbitration ─────────────────────

    function resolveDispute(Ruling calldata r, bytes calldata arbiterSig, bytes calldata signerSig)
        external
        nonReentrant
        whenNotPaused
    {
        (IMilestoneEscrow.Escrow memory e, uint256 frozen, Dispute storage d) = _disputed(r.escrowId);
        if (r.milestoneId != e.current) revert RulingMismatch();
        if (d.tier != DisputeTier.Arbitration) revert WrongTier();
        if (r.resolutionType != ResolutionType.HumanArbitration) revert WrongResolutionType();
        if (block.timestamp > r.deadline) revert RulingExpired();
        if (usedNonces[r.nonce]) revert NonceUsed();
        // Written as subtraction so a huge freelancerAmount cannot overflow the check.
        if (r.freelancerAmount > frozen || r.clientAmount != frozen - r.freelancerAmount) revert AllocationMismatch();
        _verifySignatures(r, arbiterSig, signerSig);

        usedNonces[r.nonce] = true;
        _settle(r.escrowId, r.milestoneId, d, r.freelancerAmount, r.clientAmount, r.resolutionType, r.rulingHash);
    }

    function rulingDigest(Ruling calldata r) external view returns (bytes32) {
        return _rulingDigest(r);
    }

    // ───────────────────── Internals ─────────────────────

    function _disputed(uint256 id) private view returns (IMilestoneEscrow.Escrow memory e, uint256 frozen, Dispute storage d) {
        e = escrow.escrows(id);
        if (e.status != IMilestoneEscrow.EscrowStatus.Active) revert WrongEscrowStatus();
        IMilestoneEscrow.Milestone memory m = escrow.getMilestone(id, e.current);
        if (m.status != IMilestoneEscrow.MilestoneStatus.Disputed) revert WrongMilestoneStatus();
        frozen = m.amount;
        d = disputes[id][e.current];
    }

    /// @dev Effects first (tier = Settled), then the call into the vault.
    function _settle(
        uint256 id,
        uint256 i,
        Dispute storage d,
        uint256 freelancerAmount,
        uint256 clientAmount,
        ResolutionType resolution,
        bytes32 rulingHash
    ) private {
        d.tier = DisputeTier.Settled;
        d.resolution = resolution;
        d.rulingHash = rulingHash;
        emit DisputeSettled(id, i, resolution, freelancerAmount, clientAmount, rulingHash);
        escrow.settleDispute(id, i, freelancerAmount, clientAmount);
    }

    function _verifySignatures(Ruling calldata r, bytes calldata arbiterSig, bytes calldata signerSig) private view {
        bytes32 rDigest = _rulingDigest(r);
        address arbiter = _recover(rDigest, arbiterSig);
        if (!hasRole(ARBITER_ROLE, arbiter)) revert SignerNotAuthorized();

        bytes32 authDigest = _hashTypedDataV4(keccak256(abi.encode(AUTHORIZATION_TYPEHASH, rDigest)));
        address signer = _recover(authDigest, signerSig);
        if (!hasRole(SETTLEMENT_SIGNER_ROLE, signer)) revert SignerNotAuthorized();
        if (signer == arbiter) revert SameSigner();
    }

    function _rulingDigest(Ruling calldata r) private view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(RULING_TYPEHASH, r)));
    }

    function _recover(bytes32 digest, bytes calldata sig) private pure returns (address) {
        (address a, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, sig);
        if (err != ECDSA.RecoverError.NoError) revert InvalidSignature();
        return a;
    }
}
