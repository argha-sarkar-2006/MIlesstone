# MilestoneLock

**Milestone escrow and dispute resolution for software agencies and freelancers, started from one link in WhatsApp or LinkedIn.**
Funds are locked before work begins. Evidence is hashed and kept private. Silent parties are handled by timers, and contested work goes through negotiation, AI-assisted review and an independent arbiter. **No single person or AI can both decide a disputed award and move the money.**

Built at **DEV</>NEXUS** by **Team Dark Matter** · Blockchain & Cybersecurity track

> ⚠️ **Hackathon MVP. Testnet money only (Ethereum Sepolia).** Not audited and not for mainnet. Production fiat would be held by a licensed payment partner, never by MilestoneLock.

**Live on Sepolia: 3 core contracts + `CaseRegistry` (INR proof notarization)**

| Contract | Address |
|---|---|
| `MilestoneEscrow` (vault) | [`0x35fefaDe9c239EA79996be582242B3AFA38B2eeD`](https://sepolia.etherscan.io/address/0x35fefaDe9c239EA79996be582242B3AFA38B2eeD) |
| `DisputeResolver` | [`0x472E68150b802aAdC77d447F89169344Bf034F6A`](https://sepolia.etherscan.io/address/0x472E68150b802aAdC77d447F89169344Bf034F6A) |
| `EvidenceRegistry` | [`0x453494423f92d40e56b6989cDD02CBBD0d1c1F57`](https://sepolia.etherscan.io/address/0x453494423f92d40e56b6989cDD02CBBD0d1c1F57) |
| `CaseRegistry` (INR proofs) | [`0xe0Dd21bf8C38A797Ab910C03Be28557E7f4363a7`](https://sepolia.etherscan.io/address/0xe0Dd21bf8C38A797Ab910C03Be28557E7f4363a7) |

**Backend API Documentation (Swagger / OpenAPI 3.0.3):**
- **Swagger UI:** [`http://localhost:3000/docs`](http://localhost:3000/docs) (redirect alias: [`http://localhost:3000/api/v1/docs`](http://localhost:3000/api/v1/docs))
- **OpenAPI Spec JSON:** [`http://localhost:3000/api/v1/openapi.json`](http://localhost:3000/api/v1/openapi.json)
- **Single Versioned Login (`POST`):** `POST http://localhost:3000/api/v1/auth/login`

---

## Contents

- [The problem](#the-problem)
- [How it works](#how-it-works)
- [End-to-end workflow](#end-to-end-workflow)
- [Three-tier dispute resolution](#three-tier-dispute-resolution)
- [Who does what](#who-does-what)
- [Architecture](#architecture)
- [Smart contracts](#smart-contracts-3-contracts-one-per-workflow)
- [Deployment (Sepolia)](#deployment-sepolia)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Roadmap](#roadmap)
- [Demo script](#demo-script)
- [Scope](#scope)

---

## The problem

Freelancers and agencies often agree on work over WhatsApp or LinkedIn. Advance payments are risky for both sides:

- The **client** pays upfront and the freelancer disappears.
- The **freelancer** delivers and the client stops replying.

No neutral party holds the money, acceptance criteria are vague, and there's no evidence trail. Whoever goes silent wins.
*(Source: Razorpay Fix My Itch, B2B Services, Itch Score 76.)*

## How it works

1. **Agree.** A creator (client or freelancer) drafts an escrow agreement with milestones, amounts, deadlines, and **explicit acceptance criteria** (plus optional per-escrow AI auto-resolution consent).
2. **Invite.** One invite link goes into the chat. Both client and freelancer link their wallets (SIWE) and accept the terms.
3. **Fund.** The client locks the full amount in the escrow contract before work starts.
4. **Deliver.** Milestones run **one at a time**. The freelancer submits deliverables and evidence. Files stay private, and only their hash/Merkle root goes on-chain.
5. **Review.** The client approves, requests one revision, or disputes.
6. **Resolve.** Disputes go through negotiation, then advisory AI evidence assessment, then an independent arbiter and a separate settlement signer.
7. **Settle.** The payout is executed once, then verified and reconciled. Recipients withdraw their funds (pull payments).

**Silence never wins:**

| Situation | What happens |
|---|---|
| 👻 **Freelancer ghosts** (no submission by deadline + grace period) | Anyone can call `claimRefund`, and every unreleased milestone goes back to the client. |
| 👻 **Client ghosts** (no review by the review deadline) | The keeper runs the AI evidence check. If the objective-silence policy and per-escrow consent are met, `autoRelease` pays the freelancer. Otherwise the case goes to an arbiter. |
| ✍️ **Client rejects** | First rejection: one revision with a fresh deadline. Second rejection: dispute. |

Reminders go out at 50% of each window. The contract enforces only the hard deadlines.

---

## End-to-end workflow

```mermaid
flowchart TD
    start([Start]) --> account[Sign In & Link Wallet via SIWE]
    account --> agreement[Create Escrow Draft]
    agreement --> milestones[Define Milestones &<br/>Acceptance Criteria]
    milestones --> invite[Invite Client / Freelancer]
    invite --> accept[Parties Accept Terms &<br/>Escrow Agreement]
    accept --> fund[Client Funds Escrow]
    fund --> funded{Funding Confirmed?}
    funded -- No --> fund
    funded -- Yes --> work[Freelancer Starts Work]

    work --> submit[Submit Deliverables &<br/>Evidence]
    submit --> review[Client Reviews Submission]
    review --> approved{Approved?}
    approved -- Yes --> release[Release Full Milestone<br/>Allocation]
    approved -- Revision --> revision[Request Revision]
    revision --> work
    approved -- No --> dispute[Open Dispute]

    dispute --> negotiate[Negotiation & Counter Offers]
    negotiate --> mutual{Mutual Agreement?}
    mutual -- Yes --> execute
    mutual -- No --> ai[AI Evidence Assessment]
    ai --> policy{Objective Silence Policy<br/>Eligible?}
    policy -- Yes --> auto[Policy-authorized Automatic<br/>Resolution]
    policy -- No --> assign[Assign Independent Arbiter]
    assign --> arbReview[Arbiter Reviews Evidence &<br/>Agreement]
    arbReview --> ruling[Signed Arbitration Ruling]
    ruling --> signer[Independent Settlement<br/>Signer]
    signer --> valid{Ruling & Authorization Valid?}
    valid -- No --> signer
    valid -- Yes --> execute

    auto --> execute[Execute Partial / Full<br/>Settlement]
    release --> verify
    execute --> verify[Verify Transaction &<br/>Reconcile]
    verify --> done([Settlement Completed])

    classDef step fill:#4a1f35,stroke:#7a3456,color:#f6dce8,stroke-width:1px
    classDef decision fill:#2a1220,stroke:#7a3456,color:#f6dce8,stroke-dasharray:4 3
    classDef terminal fill:#5a2440,stroke:#9a4470,color:#ffffff
    class account,agreement,milestones,invite,accept,fund,work,submit,review,release,revision,dispute,negotiate,ai,auto,assign,arbReview,ruling,signer,execute,verify step
    class funded,approved,mutual,policy,valid decision
    class start,done terminal
```

### How each step maps to the system

| Workflow step | Where it happens | Contract call / record |
|---|---|---|
| Account & wallet link → agreement & invite | Backend (Postgres) | Off-chain `DRAFT` escrow, expiring invite token (`ESCROW_CLIENT`, `ESCROW_FREELANCER`, `PLATFORM_ARBITER`) |
| Parties accept agreement | Freelancer's wallet | `accept(id)` starts milestone 0's deadline |
| Client funds escrow → funding confirmed? | Client's wallet + indexer (or Cashfree Sandbox INR) | `createEscrow(...)` with `msg.value == sum` (`EscrowCreated` event), or `PROVIDER_INR` Cashfree PG order + `verify-funding` |
| Submit deliverables & evidence | Private storage + freelancer's wallet / relayer | Malware scan, SHA-256 per file, `submitProof(id, ref)`, `anchorEvidence(...)` (Sepolia `EvidenceRegistry` or `CaseRegistry`) |
| Approved? (Yes / Revision / No) | Client's wallet (or INR provider action) | `approve(id)`; `reject(id, reason)`: 1st = revision, 2nd = dispute |
| Negotiation & counter offers | Both wallets | `proposeOffer(id, freelancerAmount)` → `acceptOffer(id)` (counterparty only) |
| AI evidence assessment | AI worker / OpenAPI (`POST /api/v1/disputes/{id}/ai-review`, Qwen or Claude) | Compares raised dispute ticket, policy/terms & evidence; `recordAIReview(id, reportHash, eligible)` (hash only, no funds move) |
| Policy-authorized automatic resolution | Keeper (`AUTOMATION_ROLE`) | `autoRelease(id, true)`: only when every eligibility condition & consent holds |
| Signed ruling → independent signer → valid? | Arbiter + signer wallets (EIP-712) | `resolveDispute(ruling, arbiterSig, signerSig)`: two different keys, nonce + deadline, executes once |
| Execute → verify & reconcile | Contract + indexer | Credits recorded, then `withdraw()`; reconciliation checks `getMilestones` |

> The contract opens a dispute on the client's **second** rejection (the first is always a revision) or when the AI check of a silent client's milestone fails.

---

## Three-tier dispute resolution

```mermaid
flowchart LR
    open([Milestone disputed<br/>funds frozen]) --> t1
    subgraph t1 [Tier 1 · Negotiation]
        o[Offers & counteroffers<br/>72h window]
    end
    subgraph t2 [Tier 2 · AI review]
        a[Structured findings<br/>advisory only]
    end
    subgraph t3 [Tier 3 · Arbitration]
        r[Arbiter signs ruling] --> s[Different key signs<br/>settlement authorization]
    end
    t1 -- counterparty accepts --> settle([Settled])
    t1 -- window expires --> t2
    t2 -- report hash recorded --> t3
    t3 -- both signatures valid --> settle
```

| Tier | Who decides | What the contract enforces |
|---|---|---|
| **1. Negotiation** | Client and freelancer | Split ≤ frozen balance. Only the counterparty can accept. Expiry never awards funds |
| **2. AI review** | Nobody (advisory) | Stores only the report hash. Moves no money. Runs only after negotiation expires |
| **3. Arbitration** | Independent arbiter + separate settlement signer | EIP-712 signatures from `ARBITER_ROLE` and `SETTLEMENT_SIGNER_ROLE`. The two keys must differ. Awards must sum to the frozen balance. Nonce and deadline are checked, and the settlement executes once |

**AI auto-resolution** applies only to the narrow *objective client-silence* case. Every condition must hold:

- global feature flag and per-escrow `autoResolveEnabled` consent are set
- the client is silent past the review deadline with zero objections
- the work was submitted and matches on-chain `proofCid`
- all acceptance criteria are structured (`OBJECTIVE` with deterministic check method)
- evidence integrity and recomputed Merkle root / manifest CID match
- no conflicting evidence or prompt-injection suspicion is flagged
- confidence ≥ 0.95 and `auto_resolution_eligible === true`
- milestone value is within `maxAutoReleaseWei`

It is off by default in production.

---

## Who does what

| Role | Responsibility | Cannot |
|---|---|---|
| Escrow creator | Drafts agreements, milestones, invites, and consent settings | Override a disputed award or release funds unilaterally |
| Client | Fund, review, approve, revise, dispute | Alter evidence history or skip settlement authorization |
| Freelancer | Accept, deliver, respond to revisions, withdraw | See a payout as complete before it is confirmed |
| Independent arbiter | Review the frozen evidence snapshot and sign a ruling | Execute the settlement or arbitrate own escrows |
| Settlement signer | Verify and authorize a valid ruling | Change the award on its merits |
| Platform super admin | Manage platform role grants (2-person approval) and ops health | Edit a ruling or authorize a settlement alone |
| AI | Analyse evidence and return structured JSON findings | Hold keys, talk to RPC/S3 write paths, sign, or authorize payouts |

---

## Architecture

```mermaid
flowchart TB
    U[Role-based users<br/>Admin · Client · Freelancer · Arbiter · Signer] --> FE[React / Vite SPA<br/>frontend/]
    W[(Browser wallet<br/>EIP-1193 / SIWE)] -. user-signed txs .-> CONTRACT
    FE --> API[Next.js REST API /api/v1<br/>auth · RBAC · idempotency]
    API --> DOM[Domain modules<br/>backend/src/modules]
    DOM --> DB[(PostgreSQL + Prisma<br/>RLS participant isolation)]
    DOM --> OUTBOX[Transactional outbox]
    OUTBOX --> Q[Redis + BullMQ]
    Q --> WK[Core & AI workers<br/>backend/worker]
    DOM --> STORE[(Private S3 / MinIO<br/>malware scan · SHA-256 · extract)]
    WK --> AI[Claude AI review adapter<br/>isolated process]
    WK --> NOTIFY[Notifications, webhooks & deadlines]
    WK --> CHAIN[Blockchain adapter<br/>relayer · event indexer]
    WK --> PAY[Payment adapter]
    PAY --> PROVIDER[Licensed payment partner / Sepolia]
    CHAIN --> RPC[Ethereum Sepolia / Local RPC]
    RPC --> CONTRACT[MilestoneEscrow vault]
    CONTRACT <--> RESOLVER[DisputeResolver]
    RPC --> RESOLVER
    RPC --> REGISTRY[EvidenceRegistry]
```

| Layer | Choice |
|---|---|
| Smart contracts | 3 contracts (vault, dispute resolver, evidence registry). Solidity ^0.8.24, Hardhat 2, OpenZeppelin 5 (`AccessControl`, `Pausable`, `ReentrancyGuard`, `EIP712`) |
| Network | Hardhat local node for development, **Ethereum Sepolia** for the demo |
| Frontend (`frontend/`) | Vite + React + TypeScript SPA with dedicated `/admin`, `/client`, and `/freelancer` role views |
| Backend (`backend/`) | Modular monolith: Next.js 15 App Router API (`/api/v1`) + separate BullMQ core and AI worker processes |
| Data | PostgreSQL + Prisma 6 with creator/participant Row-Level Security (`0002_rls`), append-only audit log (`0003_audit_append_only`), and invariant triggers (`0004_invariants`) |
| Jobs | Redis + BullMQ fed by a transactional outbox (idempotent, retryable) |
| Evidence | Private S3-compatible storage (MinIO locally), ClamAV/stub malware scan, isolated extraction worker, SHA-256, frozen Merkle snapshots |
| AI | Qwen (ModelScope / DashScope) or Claude API: strict JSON findings comparing dispute ticket, policy, and evidence with model/prompt hashes and isolated boundaries |
| Payments | `SepoliaSettlementAdapter` for Sepolia ETH; `CashfreeSandboxAdapter` (PG + Payouts V2 in INR) with Sepolia `CaseRegistry` proof anchoring |

---

## Smart contracts: 3 contracts, one per workflow

The system is split by workflow, so each contract has one job and its own roles.

| Contract | Workflow | Holds ETH | Roles |
|---|---|---|---|
| **`MilestoneEscrow`** (vault) | Funding, milestone lifecycle, ghosting timers, payouts | **Yes, the only one** | `PAUSER_ROLE`, `AUTOMATION_ROLE` |
| **`DisputeResolver`** | Tier 1 negotiation, Tier 2 AI record, Tier 3 arbitration | No | `PAUSER_ROLE`, `ARBITER_ROLE`, `SETTLEMENT_SIGNER_ROLE`, `AUTOMATION_ROLE` |
| **`EvidenceRegistry`** | Anchoring evidence hashes / Merkle roots | No | `PAUSER_ROLE`, `EVIDENCE_ANCHOR_ROLE` |

Shared types live in `contracts/interfaces/IMilestoneEscrow.sol`.

### How they work together

```mermaid
sequenceDiagram
    participant C as Client / Freelancer
    participant V as MilestoneEscrow (vault)
    participant D as DisputeResolver
    participant R as EvidenceRegistry
    C->>V: createEscrow / accept / submitProof
    Note over R: backend relayer
    R->>V: milestoneCount(id) (read-only check)
    C->>V: reject #2  (or keeper: autoRelease(false))
    V->>V: milestone → Disputed (funds frozen)
    V->>D: openDispute(id, i, direct)
    C->>D: proposeOffer / acceptOffer  (or arbiter + signer: resolveDispute)
    D->>D: dispute → Settled (effects first)
    D->>V: settleDispute(id, i, freelancerAmt, clientAmt)
    V->>V: re-check sum == frozen, credit both sides
    C->>V: withdraw()
```

- **Only the vault moves money.** `withdraw()` is the only function that sends ETH.
- **The resolver can't drain anything.** `settleDispute` accepts calls only from the resolver, and the vault re-checks that `freelancer + client == frozen balance`.
- **The resolver is set once.** `setDisputeResolver` can never be called again, so an admin can't swap in a malicious resolver.
- **EIP-712 rulings are signed against `DisputeResolver`.** Its address is the `verifyingContract` in the domain `("MilestoneLock", "1")`.

### Functions

| Contract | Function | Who | Purpose |
|---|---|---|---|
| Vault | `createEscrow(freelancer, amounts[], workWindow, reviewWindow)` | client | Lock funds. `freelancer = address(0)` is an open invite |
| Vault | `accept(id)` / `cancel(id)` | freelancer / client | Join and start milestone 0, or cancel before acceptance |
| Vault | `submitProof(id, cid)` | freelancer | Submit the evidence reference before the deadline |
| Vault | `approve(id)` / `reject(id, reason)` | client | Release, or request a revision (the 2nd rejection opens a dispute) |
| Vault | `claimRefund(id)` | anyone | Freelancer ghosted: refund all unreleased milestones |
| Vault | `autoRelease(id, aiPassed)` | `AUTOMATION_ROLE` | Client ghosted: pay on pass, Tier 3 on fail |
| Vault | `withdraw()` | any credited account | Pull payout. Works even while paused |
| Vault | `settleDispute(...)` | resolver only | Pay out a frozen milestone |
| Resolver | `proposeOffer` / `acceptOffer` | client, freelancer | Tier 1 negotiation |
| Resolver | `recordAIReview(id, reportHash, eligible)` | `AUTOMATION_ROLE` | Tier 2 advisory record (hash only) |
| Resolver | `resolveDispute(ruling, arbiterSig, signerSig)` | anyone (relayer) | Tier 3 dual-signed EIP-712 settlement |
| Registry | `anchorEvidence(id, milestoneId, root)` | `EVIDENCE_ANCHOR_ROLE` | Commit an evidence hash or Merkle root |
| All | `pause()` / `unpause()` | `PAUSER_ROLE` | Emergency stop (each contract pauses separately) |

```mermaid
stateDiagram-v2
    [*] --> Open: createEscrow (funded)
    Open --> Cancelled: cancel
    Open --> Active: accept
    Active --> Active: milestone released / settled → next milestone
    Active --> Completed: last milestone released or settled
    Active --> Refunded: claimRefund (deadline + grace, nothing submitted)
    Cancelled --> [*]
    Completed --> [*]
    Refunded --> [*]
```

**Security:**
- Checks-effects-interactions with `nonReentrant` on every ETH path.
- Custom errors, and an event for every state change.
- Exact milestone balance conservation enforced in `_validateAllocation` (`freelancerAmount <= frozen && clientAmount == frozen - freelancerAmount`).
- EIP-712 domain separation (chain ID + contract address), global nonces and deadlines.
- Separation of duties between arbiter and settlement signer.
- Disputed funds are frozen against ordinary release or refund.

**Tests: 50 passing.** They cover the lifecycle, both ghosting paths, revision, all three dispute tiers, access control, pause, reentrancy, conservation, and the boundaries between the contracts.

---

## Deployment (Sepolia)

Deployed on 2026-11-28 by the deployer `0x26c53161B9076235da337eb270Ed83fAE0B9083b`. Grace period 120 s, negotiation window 120 s (short values for live demos).

| Contract | Address | Deploy tx |
|---|---|---|
| MilestoneEscrow | [`0x2fE4a99CD8644184F002A13c5983d6c85D323f40`](https://sepolia.etherscan.io/address/0x2fE4a99CD8644184F002A13c5983d6c85D323f40) | [`0x23244af3…7adf2`](https://sepolia.etherscan.io/tx/0x23244af360f1fb4cb80ed254d8974ebf7f2012141d92d542dd08bf57a6d7adf2) |
| DisputeResolver | [`0x4571650e1e88F38856dEa4e77c5C47c7939E4bD9`](https://sepolia.etherscan.io/address/0x4571650e1e88F38856dEa4e77c5C47c7939E4bD9) | [`0xecd1f16a…ce5b`](https://sepolia.etherscan.io/tx/0xecd1f16a19e29546f9bc330916373b1b68ee16725a2d01daa46e80d7d7a4ce5b) |
| EvidenceRegistry | [`0x4EE921e1005C309Df681E667CFc03F302629dbFb`](https://sepolia.etherscan.io/address/0x4EE921e1005C309Df681E667CFc03F302629dbFb) | [`0xc9bb4a7a…a5174`](https://sepolia.etherscan.io/tx/0xc9bb4a7a19e33c83d377736373b64c30ab55e019c9cc68e8f9ce47c9d40a5174) |

**Live on-chain test results (all passed):**

| Scenario | Flow | Key tx |
|---|---|---|
| Client ghosts | create → accept → submit → approve m0 → submit m1 → `autoRelease` → withdraw | [`0xda8b9e28…42af`](https://sepolia.etherscan.io/tx/0xda8b9e286f97ad67e6fb0391a699e70585489d9100a6aa367c519ae4601642af) |
| Freelancer ghosts | create → accept → wait → `claimRefund` → withdraw | [`0xf9515225…775b`](https://sepolia.etherscan.io/tx/0xf951522554cd5c1d02a5d82e508c64e70f4087c51014b6ff5888aeff01c8775b) |
| Tier 1 dispute (cross-contract) | reject ×2 → vault calls `openDispute` → offer → `acceptOffer` → resolver calls `settleDispute` → both withdraw | [`0xb8bfd1a7…499a`](https://sepolia.etherscan.io/tx/0xb8bfd1a75f955026dc6d91ce03b448bd6e6d78efa8f16689701e9378f8e2394a) |

Tier 3 arbitration is covered by the local test suite. To run it on Sepolia, grant `ARBITER_ROLE` and `SETTLEMENT_SIGNER_ROLE` on the resolver to two different wallets.

> The earlier single-contract deployment `0xb68B…AD59` is **deprecated**: its Tier 3 path always reverted.

---

## Project structure

```text
MIlesstone/
├── README.md
├── CHANGELOG.md
├── CHANGELOG.json
├── CLAUDE.md           # working guide for AI-assisted development
├── change log.md       # contract change log with JSON records
├── doc/                # specs, UI sitemap, design docs, migration guide
├── frontend/           # Vite React TypeScript role dashboards
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/            # Next.js API (/api/v1), Prisma/Postgres, BullMQ workers
│   ├── prisma/         # schema, migrations (0001_init..0004_invariants), seed
│   ├── scripts/        # ABI generator, deployment registration, ops CLI
│   ├── src/            # App Router routes, domain modules, shared infrastructure
│   ├── worker/         # core and isolated AI worker processes
│   └── tests/          # unit & integration tests
└── web3/               # Hardhat project
    ├── contracts/      # MilestoneEscrow.sol (vault), DisputeResolver.sol, EvidenceRegistry.sol,
    │                   # interfaces/IMilestoneEscrow.sol, mocks/ (test-only)
    ├── test/           # lifecycle, ghosting & revision, 3 dispute tiers, security, boundaries (50 tests)
    ├── scripts/        # deploy.ts (deploys + wires all 3), onchain-test.ts, handover-admin.ts
    ├── deployments/    # sepolia.json (addresses + tx hashes)
    └── hardhat.config.ts
```

---

## Getting started

### 1. Frontend dashboards (`frontend/`)

The React SPA exposes a dedicated entry URL for each dashboard role:

- Admin: `/admin` (for example, `/admin/projects`)
- Client: `/client` (for example, `/client/reviews`)
- Freelancer: `/freelancer` (for example, `/freelancer/submissions`)

```bash
cd frontend
npm install
npm run dev         # Vite dev server
npm run typecheck   # TypeScript check
npm run build       # Production bundle
```

Each URL opens a fixed role application with no role-switching panel. Currently the dashboard pages run on local demo fixtures while API integration with `/api/v1` is wired up.

### 2. Backend API & workers (`backend/`)

```bash
cd backend
cp .env.example .env
npm install

# Start local PostgreSQL, Redis, and MinIO
docker compose up -d postgres redis minio

# Generate Prisma client, apply migrations, and seed demo/ops defaults
npm run db:generate
npm run db:migrate
npm run db:seed

# Start API server and workers (separate terminals)
npm run dev         # Next.js API on :3000 (Swagger UI at /docs, OpenAPI at /api/v1/openapi.json)
npm run worker      # Core worker (outbox, deadlines, indexer, relayers, webhooks, evidence)
npm run worker:ai   # Isolated AI review worker

# Validation & tests
npm run typecheck
npm run lint
npm test            # Vitest unit suite
npm run build
```

#### Vercel deployment prerequisites

The backend needs managed PostgreSQL and Redis; Vercel does not provide either
at `localhost`. Configure the Vercel project with **Root Directory** set to
`backend` and set these environment variables for every deployed environment:

- `DATABASE_URL` — application connection URL.
- `DIRECT_DATABASE_URL` — owner/migration connection URL for the same database.
- `REDIS_URL` — a managed Redis TLS URL (for example, an Upstash `rediss://…` URL).

`backend/vercel.json` runs `prisma migrate deploy` before the production build.
The database user supplied in `DIRECT_DATABASE_URL` must be permitted to create
the schema and apply all migrations. Seed data is optional; run `npm run db:seed`
once with the same deployment environment only when the demo accounts and sample
records are wanted.

#### API Documentation & Authentication (`/api/v1`)

- **Swagger UI:** [`http://localhost:3000/docs`](http://localhost:3000/docs) (alias: [`http://localhost:3000/api/v1/docs`](http://localhost:3000/api/v1/docs))
- **OpenAPI 3.0.3 JSON:** [`http://localhost:3000/api/v1/openapi.json`](http://localhost:3000/api/v1/openapi.json)
- **Single versioned login (`POST`):** `POST http://localhost:3000/api/v1/auth/login` (supports `siwe`, `token`, and dev `demo`), `POST /api/v1/auth/challenge`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/session`
- **Dashboards & pages:** `GET /api/v1/dashboard`, `GET /api/v1/dashboard/{role}/overview`, and `GET /api/v1/dashboard/{role}/pages/{page}` for every `admin`, `client`, and `freelancer` page

### 3. Smart contracts (`web3/`)

```bash
cd web3
npm install
npx hardhat compile
npx hardhat test                                              # 50 tests across lifecycle, silence, disputes, security & contract boundaries

# Local chain
npx hardhat node                                              # terminal 1
npx hardhat run scripts/deploy.ts --network localhost         # terminal 2
npx hardhat run scripts/onchain-test.ts --network localhost   # 3 scenarios, prints tx hashes

# Sepolia (fill web3/.env first)
npx hardhat run scripts/deploy.ts --network sepolia           # deploys + wires all 3 contracts
EXISTING_CONTRACT=0x2fE4a99CD8644184F002A13c5983d6c85D323f40 \
EXISTING_RESOLVER=0x4571650e1e88F38856dEa4e77c5C47c7939E4bD9 \
npx hardhat run scripts/onchain-test.ts --network sepolia     # ~5 min, Etherscan links per tx

# Admin Safe handover (all 3 contracts)
npx hardhat run scripts/handover-admin.ts --network sepolia   # transfer & renounce admin/pauser roles to Safe
```

### Environment variables

Copy `web3/.env.example` to `web3/.env` and `backend/.env.example` to `backend/.env`. **Never commit `.env`. Use a dedicated testnet wallet, never your main account.**

| Package | Variable | Used for |
|---|---|---|
| `web3` | `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `ETHERSCAN_API_KEY` | Deploy and verify |
| `web3` | `ARBITER_ADDRESS`, `SETTLEMENT_SIGNER_ADDRESS` | Tier 3 keys (must be two different addresses) |
| `web3` | `AUTOMATION_ADDRESS`, `EVIDENCE_ANCHOR_ADDRESS` | Explicit relayer role grants (no deployer fallback) |
| `web3` | `SAFE_ADDRESS`, `ESCROW_CONTRACT_ADDRESS`, `DISPUTE_RESOLVER_ADDRESS`, `EVIDENCE_REGISTRY_ADDRESS` | Admin handover to a Safe (all 3 contracts) |
| `web3` | `GRACE_PERIOD_SECONDS`, `NEGOTIATION_WINDOW_SECONDS` | Timers (use 60–120 s for live demos) |
| `backend` | `DATABASE_URL`, `DIRECT_DATABASE_URL`, `REDIS_URL` | Postgres (app/owner roles) + BullMQ queues |
| `backend` | `AUTH_SECRET`, `API_KEY_PEPPER`, `WEBHOOK_SECRET_ENC_KEY` | Session auth, scoped API keys, webhook HMAC encryption |
| `backend` | `CHAIN_ID`, `ESCROW_CONTRACT_ADDRESS`, `DISPUTE_RESOLVER_ADDRESS`, `EVIDENCE_REGISTRY_ADDRESS`, `RPC_URL`, `AUTOMATION_RELAYER_KEY`, `EVIDENCE_ANCHOR_RELAYER_KEY` | Indexer & relayers (never set keys in `worker-ai`) |
| `backend` | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Private MinIO/S3 evidence storage |
| `backend` | `ANTHROPIC_API_KEY`, `AI_MODEL`, `AUTO_RESOLVE_ENABLED` | AI review (`worker-ai` only) & auto-release policy gates |

---

## Roadmap

- [x] **Contracts:** split into vault + dispute resolver + evidence registry, with roles, three dispute tiers, EIP-712, pull withdrawals, pause and balance conservation (50/50 tests passing)
- [x] **Sepolia:** all 3 contracts deployed, live scenario run verified on Etherscan; Safe handover script
- [x] **Backend foundation:** Postgres/Prisma migrations, creator/participant RLS policies, SIWE auth, wallet linking, API keys, platform role grants
- [x] **Dispute engine:** transactional outbox + BullMQ deadlines, evidence quarantine/scanning/extraction/Merkle snapshots, chain event indexer & relayers
- [x] **AI review + arbitration:** isolated Claude adapter, deterministic auto-release eligibility engine, arbiter assignment, settlement signer authorization
- [x] **Frontend workspace:** Vite React TypeScript role dashboards organized under `frontend/`
- [ ] **Frontend-backend integration:** connect React role dashboards, arbiter, and signer views to live `/api/v1` endpoints and wallet flows
- [ ] **Demo rehearsal** from a fresh local/Sepolia deployment

---

## Demo script

1. The client creates a 3-milestone escrow and locks test ETH. Show the locked balance.
2. The invite link is shared in WhatsApp. The freelancer connects a wallet and accepts.
3. The freelancer uploads evidence. The file is stored privately, and its hash appears on-chain on Etherscan.
4. The client goes silent. The keeper runs the AI review, the policy checks pass, and `autoRelease` pays the freelancer.
5. Next milestone: the client rejects twice. The vault freezes the funds and hands the case to `DisputeResolver`. It settles by mutual offer, or goes on to AI review and a dual-signed arbiter ruling.
6. Last milestone: the freelancer goes silent, and `claimRefund` returns the remaining funds to the client.

---

## Scope

**In the MVP:**
- User sessions, SIWE wallet linking, and escrow-scoped client/freelancer roles
- Agreements with structured milestones and acceptance criteria
- Sepolia funding
- Submissions, revisions and disputes
- Private hashed & scanned evidence
- Negotiation
- AI structured findings (advisory) and opt-in objective-silence auto-release
- Independent arbiter + separate settlement signer
- Pull withdrawals
- Append-only audit log
- Notifications & webhooks

**Not in the MVP:**
- Organizations and multi-tenant org billing (`/orgs/**`)
- Production custody or fiat settlement
- Stablecoins
- External arbitration (evidence export only)
- Arbitrator marketplace
- Fully autonomous AI judging
- Multi-arbiter panels
- Mobile apps
- White-label
- International payments
- Mainnet

---

## Team

**Team Dark Matter** at DEV</>NEXUS.
