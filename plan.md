# Web3 API Endpoint Plan

This plan covers every backend `/api/v1` endpoint that touches the chain, mapped to the contract and function it hits, who signs, and what has to change for the 3-contract deployment.

**Network:** Ethereum Sepolia (`chainId 11155111`)

| Contract | Address | Deploy tx |
|---|---|---|
| `MilestoneEscrow` (vault) | `0x35fefaDe9c239EA79996be582242B3AFA38B2eeD` | `0x9d7077edc57d9773d78f938e28a15e3d83b315a1ebbb32823f1f6564810ba407` |
| `DisputeResolver` | `0x472E68150b802aAdC77d447F89169344Bf034F6A` | `0x435fe25a33251f7ee16cc6034da83953c3a1ba0935cb4a1cb36d926e17ca9078` |
| `EvidenceRegistry` | `0x453494423f92d40e56b6989cDD02CBBD0d1c1F57` | `0x85907d0f3d2e5efa128a6897c47020c7d08615354da67f3cd5a3980f9092cbba` |

> ⚠️ **Current gap:** the backend (`backend/src/generated/milestoneEscrow.ts`, `src/modules/blockchain/*`) still uses the **old single-contract ABI and one address** (`ESCROW_CONTRACT_ADDRESS`). Every row marked **Change** below breaks until Phase 1 is done.

---

## How a web3 endpoint works

There are three call patterns. Each endpoint uses exactly one of them.

| Pattern | Flow | Who pays gas / signs |
|---|---|---|
| **A. Prepare → user signs** | `POST …/prepare` returns a `PreparedTx` (`to`, `data`, `value`, `chainId`) and a `chain_intent` row. The browser wallet signs and sends it, then `POST /chain/intents/{id}/submit` with the tx hash. The indexer confirms it. | Client or freelancer (MetaMask) |
| **B. Relayer** | The worker sends the tx with a role key (`AUTOMATION_ROLE`, `EVIDENCE_ANCHOR_ROLE`) after re-checking on-chain state. | Platform relayer key |
| **C. Read** | `readContract` / `getLogs` through viem. No tx. | Nobody |

Rule: the backend **never** holds client or freelancer keys. The API returns unsigned data; the wallet signs.

---

## Phase 1: Point the backend at the 3 contracts

1. **ABIs:** regenerate from `web3/artifacts` into three files:
   - `generated/milestoneEscrow.ts`
   - `generated/disputeResolver.ts`
   - `generated/evidenceRegistry.ts`
2. **Env vars:** add `DISPUTE_RESOLVER_ADDRESS` and `EVIDENCE_REGISTRY_ADDRESS` next to `ESCROW_CONTRACT_ADDRESS`. Load all three in `modules/blockchain/deployments.ts`.
3. **EIP-712:** `modules/blockchain/eip712.ts` must use **`DisputeResolver`** as the `verifyingContract`, not the vault.
4. **Contract boot metadata:** `reads.ts` `readContractBootMetadata` must read:
   - `gracePeriod` from the vault;
   - `negotiationWindow`, `eip712Domain`, `usedNonces` and `rulingDigest` from the resolver.
5. **Indexer:** `modules/blockchain/indexer.ts` must call `getLogs` on **all three addresses**, and decode each log with the matching ABI. Events per contract:

| Contract | Events |
|---|---|
| Vault | `EscrowCreated`, `EscrowAccepted`, `EscrowCancelled`, `EscrowCompleted`, `MilestoneStarted`, `ProofSubmitted`, `MilestoneApproved`, `MilestoneRejected`, `RevisionGranted`, `AutoReleased`, `Refunded`, `MilestoneFrozen`, `MilestoneSettled`, `Credited`, `Withdrawn` |
| Resolver | `DisputeOpened`, `OfferProposed`, `AIReviewRecorded`, `DisputeSettled` |
| Registry | `EvidenceAnchored` |

   A cross-contract settlement emits `DisputeSettled` (resolver) **and** `MilestoneSettled` + `Credited` (vault) **in the same tx**. Join them by tx hash.
6. **Remove the `DisputeSettled(ObjectiveSilence)` dependency:** the vault no longer emits it for a successful `autoRelease`. Use `AutoReleased(aiPassed=true)` + `MilestoneApproved`-free `Credited` instead.

---

## Phase 2: Endpoint → contract map

### Escrow lifecycle (vault)

| Endpoint | Pattern | Contract.function | Status |
|---|---|---|---|
| `POST /v1/escrows/{id}/fund/prepare` | A | `MilestoneEscrow.createEscrow(freelancer, amounts[], workWindow, reviewWindow)` + `value` | Same |
| `POST /v1/invitations/{token}/accept` | A | `MilestoneEscrow.accept(id)` | Same |
| `POST /v1/escrows/{id}/accept/prepare` | A | `MilestoneEscrow.accept(id)` | Same |
| `POST /v1/escrows/{id}/cancel/prepare` | A | `MilestoneEscrow.cancel(id)` | Same |
| `POST /v1/milestones/{id}/submit/prepare` | A | `MilestoneEscrow.submitProof(id, cid)` | Same |
| `POST /v1/milestones/{id}/approve/prepare` | A | `MilestoneEscrow.approve(id)` | Same |
| `POST /v1/milestones/{id}/request-revision/prepare` | A | `MilestoneEscrow.reject(id, reason)` (1st rejection = revision) | Same |
| `POST /v1/milestones/{id}/dispute/prepare` | A | `MilestoneEscrow.reject(id, reason)` (2nd rejection, then vault → `DisputeResolver.openDispute`) | Same call. The resulting dispute must be read from the **resolver** |
| `POST /v1/escrows/{id}/claim-refund/prepare` | A (anyone) | `MilestoneEscrow.claimRefund(id)` | Same |
| `POST /v1/withdrawals/prepare` | A | `MilestoneEscrow.withdraw()` | Same |
| `GET /v1/escrows/{id}/chain` | C | `MilestoneEscrow.escrows(id)`, `getMilestones(id)`, `paused()` | **Change:** add `DisputeResolver.disputes(id, i)` for disputed milestones |
| `GET /v1/escrows/{id}/events` | C | Indexed events (DB) | **Change:** include resolver and registry events |
| `GET /v1/payouts/me` | C | `MilestoneEscrow.credits(addr)` | Same |

### Disputes (resolver)

| Endpoint | Pattern | Contract.function | Status |
|---|---|---|---|
| `POST /v1/disputes/{id}/offers/prepare` | A | `DisputeResolver.proposeOffer(id, freelancerAmount)` | **Change:** `to` = resolver address, resolver ABI |
| `POST /v1/disputes/{id}/offers/{offerId}/accept/prepare` | A | `DisputeResolver.acceptOffer(id)` | **Change:** `to` = resolver |
| `POST /v1/disputes/{id}/offers/{offerId}/reject` | off-chain | None. Just let the offer stand or counter it | Same |
| `GET /v1/disputes/{id}` | C | `DisputeResolver.disputes(id, i)` | **Change:** read from the resolver, not the vault |
| `POST /v1/internal/disputes/{id}/ai-review` | B (`AUTOMATION_ROLE`) | `DisputeResolver.recordAIReview(id, reportHash, eligible)` | **Change:** relayer must target the resolver. Role must be granted **on the resolver**. **DR-1 (409 FEATURE_DISABLED) can be removed** for new deployments |

### Arbitration and settlement signing (resolver, EIP-712)

| Endpoint | Pattern | Contract.function | Status |
|---|---|---|---|
| `POST /v1/arbiter/cases/{assignmentId}/decision/sign` | wallet `signTypedData` | Off-chain `Ruling` signature; domain `("MilestoneLock","1", 11155111, DisputeResolver)` | **Change:** domain address |
| `GET /v1/signer/settlements/{instructionId}/typed-data` | C | `DisputeResolver.rulingDigest(r)` → `SettlementAuthorization(rulingDigest)` | **Change:** call the resolver |
| `POST /v1/signer/settlements/{instructionId}/authorize` | wallet `signTypedData` | Off-chain authorization signature | **Change:** domain address |
| `GET /v1/settlements/{id}/execution-bundle` | A (anyone) | `DisputeResolver.resolveDispute(ruling, arbiterSig, signerSig)` | **Change:** `to` = resolver. Pre-check `usedNonces` on the resolver |
| `POST /v1/arbiter/cases/{id}/accept`, `/decline`, `/decision/draft`, `/late-evidence` | off-chain | None (DB workflow only) | Same |

### Evidence (registry)

| Endpoint | Pattern | Contract.function | Status |
|---|---|---|---|
| `POST /v1/evidence/{versionId}/confirm` → worker | B (`EVIDENCE_ANCHOR_ROLE`) | `EvidenceRegistry.anchorEvidence(id, milestoneId, root)` | **Change:** relayer target = registry. ⚠️ No address has `EVIDENCE_ANCHOR_ROLE` on the new registry yet: set `EVIDENCE_ANCHOR_ADDRESS` and grant it |
| `GET /v1/evidence/{versionId}` | C | `EvidenceRegistry.evidenceRoots(id, i)` (to show the anchored root) | **Change:** previously read `getMilestone().evidenceRoot`, which no longer exists |

### Automation (worker, no public endpoint)

| Job | Pattern | Contract.function | Status |
|---|---|---|---|
| Review deadline passed | B (`AUTOMATION_ROLE`) | `MilestoneEscrow.autoRelease(id, aiPassed)` | Same contract. On `false`, the dispute now lives in the resolver |
| Deadline + grace passed | B (or anyone) | `MilestoneEscrow.claimRefund(id)` | Same |
| 50% reminders | off-chain | None | Same |

### Chain intents, wallets and admin

| Endpoint | Pattern | Contract.function | Status |
|---|---|---|---|
| `POST /v1/chain/intents/{intentId}/submit` | C | `getTransactionReceipt(hash)`; checks `to` ∈ {vault, resolver, registry} | **Change:** allow all three `to` addresses |
| `GET /v1/chain/intents/{intentId}` | C | Receipt + confirmations | Same |
| `POST /v1/chain/intents/{intentId}/abandon` | off-chain | None | Same |
| `POST /v1/wallets/siwe/nonce`, `/siwe/verify` | off-chain | SIWE signature (`chainId 11155111`) | Same |
| `POST /v1/admin/arbiters` | C | `DisputeResolver.hasRole(ARBITER_ROLE, addr)` | **Change:** check the resolver |
| `POST /v1/admin/settlement-signers` | C | `DisputeResolver.hasRole(SETTLEMENT_SIGNER_ROLE, addr)`; must differ from the arbiter | **Change:** check the resolver |
| `POST /v1/admin/chain/reindex` | C | `getLogs` from block N on all 3 contracts | **Change:** 3 addresses |
| `GET /v1/admin/health` | C | `paused()` on all 3, the relayer's balance, the indexer's lag | **Change:** 3 contracts |

---

## Phase 3: Testing each endpoint

For every **A** endpoint:
1. **Unit test:** the `prepare` handler returns the right `to` address, the right decoded function and args (decode `data` with the matching ABI), and the right `value`.
2. **Local integration test:**
   - run `npx hardhat node`, then `scripts/deploy.ts --network localhost`;
   - sign the `PreparedTx` with a Hardhat account and call `/chain/intents/{id}/submit`;
   - assert the indexer moves the DB state (`IN_PROGRESS` → `SUBMITTED` → …).
3. **Sepolia smoke test:** repeat `scripts/onchain-test.ts` through the API instead of directly. Store tx hashes in `change log.md`.

Order to verify end to end (matches the demo script):
1. fund
2. accept
3. submit + anchor evidence
4. `autoRelease`
5. reject ×2 → offer → accept
6. Tier 3:
   - expire negotiation
   - AI review
   - arbiter sign
   - signer authorize
   - execution bundle
7. `claimRefund`
8. withdraw

---

## Open items

- [ ] **Verify** all 3 contracts on Etherscan with `npx hardhat verify --network sepolia <addr> <args>`. The previous run was interrupted. Etherscan's "find similar contracts" shows nothing until the contracts are verified.
- [ ] **Grant `EVIDENCE_ANCHOR_ROLE`** on `EvidenceRegistry` to the evidence relayer.
- [ ] **Remove the typo key `"linkes"`** in `web3/deployments/sepolia.json`, or rename it to `"link"`, so tools that parse the file stay consistent.
- [ ] **Update the README, change log and `dock/example.json`** to the new addresses above.
