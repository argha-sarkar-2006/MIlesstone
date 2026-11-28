// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IMilestoneEscrow, IDisputeResolver} from "./interfaces/IMilestoneEscrow.sol";

/// @title MilestoneEscrow (workflow 1: funds + lifecycle + silence timers)
/// @notice The vault. Holds every escrow's ETH, runs create/accept/submit/approve/reject and the
///         two ghosting timers. Contested milestones are frozen here and handed to the
///         DisputeResolver, which is the ONLY address allowed to settle them.
///         All money leaves via pull withdrawals (`withdraw`).
contract MilestoneEscrow is IMilestoneEscrow, AccessControl, Pausable, ReentrancyGuard {
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant AUTOMATION_ROLE = keccak256("AUTOMATION_ROLE");
    uint256 public constant MAX_MILESTONES = 20;

    uint64 public immutable gracePeriod;
    /// @notice Set once by the admin, then fixed: the admin cannot later swap in a resolver that drains disputes.
    address public disputeResolver;

    uint256 public escrowCount;
    mapping(uint256 => Escrow) private _escrows;
    mapping(uint256 => Milestone[]) private _milestones;
    mapping(address => uint256) public credits;

    error InvalidAmounts();
    error InvalidWindow();
    error InvalidFreelancer();
    error EscrowNotFound();
    error WrongEscrowStatus();
    error WrongMilestoneStatus();
    error NotClient();
    error NotFreelancer();
    error DeadlinePassed();
    error DeadlineNotPassed();
    error EmptyProof();
    error NotResolver();
    error ResolverNotSet();
    error ResolverAlreadySet();
    error AllocationMismatch();
    error NothingToWithdraw();
    error TransferFailed();

    event DisputeResolverSet(address resolver);
    event EscrowCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 total, uint256 milestoneCount);
    event EscrowAccepted(uint256 indexed id, address indexed freelancer);
    event EscrowCancelled(uint256 indexed id);
    event EscrowCompleted(uint256 indexed id);
    event MilestoneStarted(uint256 indexed id, uint256 indexed milestoneId, uint64 deadline);
    event ProofSubmitted(uint256 indexed id, uint256 indexed milestoneId, string cid, uint64 reviewDeadline);
    event MilestoneApproved(uint256 indexed id, uint256 indexed milestoneId, uint256 amount);
    event MilestoneRejected(uint256 indexed id, uint256 indexed milestoneId, string reason, uint8 rejections);
    event RevisionGranted(uint256 indexed id, uint256 indexed milestoneId, uint64 newDeadline);
    event AutoReleased(uint256 indexed id, uint256 indexed milestoneId, bool aiPassed);
    event Refunded(uint256 indexed id, address indexed client, uint256 amount, address indexed caller);
    event MilestoneFrozen(uint256 indexed id, uint256 indexed milestoneId);
    event MilestoneSettled(uint256 indexed id, uint256 indexed milestoneId, uint256 freelancerAmount, uint256 clientAmount);
    event Credited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);

    constructor(address admin, uint64 gracePeriod_) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        gracePeriod = gracePeriod_;
    }

    function setDisputeResolver(address resolver) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (disputeResolver != address(0)) revert ResolverAlreadySet();
        disputeResolver = resolver;
        emit DisputeResolverSet(resolver);
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    // ───────────────────────────── Lifecycle ─────────────────────────────

    function createEscrow(address freelancer, uint256[] calldata amounts, uint64 workWindow, uint64 reviewWindow)
        external
        payable
        whenNotPaused
        returns (uint256 id)
    {
        uint256 n = amounts.length;
        if (n == 0 || n > MAX_MILESTONES) revert InvalidAmounts();
        if (workWindow == 0 || reviewWindow == 0) revert InvalidWindow();
        if (freelancer == msg.sender) revert InvalidFreelancer();

        uint256 sum;
        for (uint256 i; i < n; ++i) {
            if (amounts[i] == 0 || amounts[i] > type(uint128).max) revert InvalidAmounts();
            sum += amounts[i];
        }
        if (sum != msg.value) revert InvalidAmounts();

        id = escrowCount++;
        _escrows[id] = Escrow(msg.sender, freelancer, workWindow, reviewWindow, 0, EscrowStatus.Open, sum);
        for (uint256 i; i < n; ++i) {
            _milestones[id].push(Milestone(uint128(amounts[i]), 0, 0, MilestoneStatus.Pending, 0, ""));
        }
        emit EscrowCreated(id, msg.sender, freelancer, sum, n);
    }

    function accept(uint256 id) external whenNotPaused {
        Escrow storage e = _get(id);
        if (e.status != EscrowStatus.Open) revert WrongEscrowStatus();
        if (e.freelancer == address(0)) {
            if (msg.sender == e.client) revert InvalidFreelancer();
            e.freelancer = msg.sender;
        } else if (msg.sender != e.freelancer) {
            revert NotFreelancer();
        }
        e.status = EscrowStatus.Active;
        emit EscrowAccepted(id, msg.sender);
        _startMilestone(id, 0, e.workWindow);
    }

    function cancel(uint256 id) external whenNotPaused {
        Escrow storage e = _get(id);
        if (msg.sender != e.client) revert NotClient();
        if (e.status != EscrowStatus.Open) revert WrongEscrowStatus();
        e.status = EscrowStatus.Cancelled;
        _credit(e.client, e.total);
        emit EscrowCancelled(id);
    }

    function submitProof(uint256 id, string calldata cid) external whenNotPaused {
        Escrow storage e = _get(id);
        if (e.status != EscrowStatus.Active) revert WrongEscrowStatus();
        if (msg.sender != e.freelancer) revert NotFreelancer();
        if (bytes(cid).length == 0) revert EmptyProof();

        Milestone storage m = _milestones[id][e.current];
        if (m.status != MilestoneStatus.Pending) revert WrongMilestoneStatus();
        if (block.timestamp > m.deadline) revert DeadlinePassed();

        m.status = MilestoneStatus.Submitted;
        m.proofCid = cid;
        m.reviewDeadline = uint64(block.timestamp) + e.reviewWindow;
        emit ProofSubmitted(id, e.current, cid, m.reviewDeadline);
    }

    function approve(uint256 id) external whenNotPaused {
        Escrow storage e = _get(id);
        if (msg.sender != e.client) revert NotClient();
        Milestone storage m = _submitted(id, e);
        m.status = MilestoneStatus.Released;
        _credit(e.freelancer, m.amount);
        emit MilestoneApproved(id, e.current, m.amount);
        _advance(id, e);
    }

    /// @notice 1st rejection: one revision with a fresh deadline. 2nd: frozen, Tier 1 in the resolver.
    function reject(uint256 id, string calldata reason) external whenNotPaused {
        Escrow storage e = _get(id);
        if (msg.sender != e.client) revert NotClient();
        Milestone storage m = _submitted(id, e);

        m.rejections += 1;
        emit MilestoneRejected(id, e.current, reason, m.rejections);
        if (m.rejections == 1) {
            m.status = MilestoneStatus.Pending;
            m.deadline = uint64(block.timestamp) + e.workWindow;
            emit RevisionGranted(id, e.current, m.deadline);
        } else {
            _freeze(id, e.current, m, false);
        }
    }

    // ───────────────────────────── Silence timers ─────────────────────────────

    function claimRefund(uint256 id) external nonReentrant whenNotPaused {
        Escrow storage e = _get(id);
        if (e.status != EscrowStatus.Active) revert WrongEscrowStatus();
        Milestone[] storage ms = _milestones[id];
        if (ms[e.current].status != MilestoneStatus.Pending) revert WrongMilestoneStatus();
        if (block.timestamp <= uint256(ms[e.current].deadline) + gracePeriod) revert DeadlineNotPassed();

        uint256 refund;
        for (uint256 i = e.current; i < ms.length; ++i) {
            if (ms[i].status == MilestoneStatus.Pending) {
                ms[i].status = MilestoneStatus.Refunded;
                refund += ms[i].amount;
            }
        }
        e.status = EscrowStatus.Refunded;
        _credit(e.client, refund);
        emit Refunded(id, e.client, refund, msg.sender);
    }

    /// @notice Client ghosted. Pass: freelancer paid. Fail: frozen, straight to Tier 3 in the resolver.
    function autoRelease(uint256 id, bool aiPassed) external onlyRole(AUTOMATION_ROLE) whenNotPaused {
        Escrow storage e = _get(id);
        Milestone storage m = _submitted(id, e);
        if (block.timestamp <= m.reviewDeadline) revert DeadlineNotPassed();

        emit AutoReleased(id, e.current, aiPassed);
        if (aiPassed) {
            m.status = MilestoneStatus.Released;
            _credit(e.freelancer, m.amount);
            _advance(id, e);
        } else {
            _freeze(id, e.current, m, true);
        }
    }

    // ───────────────────────────── Resolver hook ─────────────────────────────

    /// @notice Pays out a frozen milestone. Only the resolver may call; the vault still enforces conservation
    ///         itself, so a buggy resolver can never move more (or less) than the frozen balance.
    function settleDispute(uint256 id, uint256 milestoneId, uint256 freelancerAmount, uint256 clientAmount)
        external
        whenNotPaused
    {
        if (msg.sender != disputeResolver) revert NotResolver();
        Escrow storage e = _get(id);
        if (e.status != EscrowStatus.Active || milestoneId != e.current) revert WrongEscrowStatus();
        Milestone storage m = _milestones[id][milestoneId];
        if (m.status != MilestoneStatus.Disputed) revert WrongMilestoneStatus();
        if (freelancerAmount > m.amount || clientAmount != m.amount - freelancerAmount) revert AllocationMismatch();

        m.status = freelancerAmount > 0 ? MilestoneStatus.Released : MilestoneStatus.Refunded;
        if (freelancerAmount > 0) _credit(e.freelancer, freelancerAmount);
        if (clientAmount > 0) _credit(e.client, clientAmount);
        emit MilestoneSettled(id, milestoneId, freelancerAmount, clientAmount);
        _advance(id, e);
    }

    // ───────────────────────────── Funds ─────────────────────────────

    /// @notice The only function that sends ETH. Works while paused so a pause never traps funds.
    function withdraw() external nonReentrant {
        uint256 amount = credits[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credits[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    // ───────────────────────────── Views ─────────────────────────────

    function escrows(uint256 id) external view returns (Escrow memory) { return _get(id); }

    function getMilestones(uint256 id) external view returns (Milestone[] memory) {
        _get(id);
        return _milestones[id];
    }

    function getMilestone(uint256 id, uint256 i) external view returns (Milestone memory) {
        _get(id);
        return _milestones[id][i];
    }

    function milestoneCount(uint256 id) external view returns (uint256) {
        _get(id);
        return _milestones[id].length;
    }

    // ───────────────────────────── Internals ─────────────────────────────

    function _get(uint256 id) private view returns (Escrow storage e) {
        if (id >= escrowCount) revert EscrowNotFound();
        e = _escrows[id];
    }

    function _submitted(uint256 id, Escrow storage e) private view returns (Milestone storage m) {
        if (e.status != EscrowStatus.Active) revert WrongEscrowStatus();
        m = _milestones[id][e.current];
        if (m.status != MilestoneStatus.Submitted) revert WrongMilestoneStatus();
    }

    function _freeze(uint256 id, uint256 i, Milestone storage m, bool direct) private {
        address r = disputeResolver;
        if (r == address(0)) revert ResolverNotSet();
        m.status = MilestoneStatus.Disputed; // blocks approve / refund / autoRelease
        emit MilestoneFrozen(id, i);
        IDisputeResolver(r).openDispute(id, i, direct);
    }

    function _advance(uint256 id, Escrow storage e) private {
        uint256 next = uint256(e.current) + 1;
        if (next >= _milestones[id].length) {
            e.status = EscrowStatus.Completed;
            emit EscrowCompleted(id);
        } else {
            e.current = uint32(next);
            _startMilestone(id, next, e.workWindow);
        }
    }

    function _startMilestone(uint256 id, uint256 i, uint64 workWindow) private {
        uint64 dl = uint64(block.timestamp) + workWindow;
        _milestones[id][i].deadline = dl;
        emit MilestoneStarted(id, i, dl);
    }

    function _credit(address to, uint256 amount) private {
        credits[to] += amount;
        emit Credited(to, amount);
    }
}
