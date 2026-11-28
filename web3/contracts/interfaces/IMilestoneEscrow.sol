// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Shared types + the surface other MilestoneLock contracts use to talk to the vault.
interface IMilestoneEscrow {
    enum EscrowStatus { Open, Active, Completed, Refunded, Cancelled }
    enum MilestoneStatus { Pending, Submitted, Released, Refunded, Disputed }

    struct Escrow {
        address client;
        address freelancer; // address(0) = open invite until someone accepts
        uint64 workWindow;
        uint64 reviewWindow;
        uint32 current; // index of the active milestone
        EscrowStatus status;
        uint256 total;
    }

    struct Milestone {
        uint128 amount;
        uint64 deadline;
        uint64 reviewDeadline;
        MilestoneStatus status;
        uint8 rejections;
        string proofCid;
    }

    function escrows(uint256 id) external view returns (Escrow memory);
    function getMilestone(uint256 id, uint256 i) external view returns (Milestone memory);
    function milestoneCount(uint256 id) external view returns (uint256);

    /// @notice Called only by the DisputeResolver to pay out a frozen milestone.
    function settleDispute(uint256 id, uint256 milestoneId, uint256 freelancerAmount, uint256 clientAmount) external;
}

/// @notice The vault calls this when a milestone becomes contested.
interface IDisputeResolver {
    /// @param direct true = skip negotiation and go straight to Tier 3 (failed AI check on a silent client).
    function openDispute(uint256 id, uint256 milestoneId, bool direct) external;
}
