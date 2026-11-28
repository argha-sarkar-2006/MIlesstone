# Changelog

## 2026-11-28 — Backend service, MVP scoping, Tier 3 contract fix, and frontend folder cleanup

### Added

- Full backend service under `backend/` implementing the modular monolith design (`/api/v1` Next.js App Router + BullMQ workers + PostgreSQL/Prisma + MinIO + viem):
  - Identity, SIWE wallet verification, scoped API keys, and two-person `PlatformRoleGrant` approvals.
  - Escrow draft, acceptance, participant invitations (`ESCROW_CLIENT`, `ESCROW_FREELANCER`, `PLATFORM_ARBITER`), funding intent/verification, and deadline tracking.
  - Evidence upload presigning, quarantine malware scan, SHA-256 verification, isolated extraction (`EVIDENCE_EXTRACT_WORKER` sentinel), and Merkle snapshot freezing.
  - Isolated advisory Claude AI review adapter, deterministic auto-release eligibility engine, 3-tier dispute resolution, independent arbiter assignment/EIP-712 signing, and separate settlement signer authorization.
  - Chain event indexer (`strict: true`), automation/evidence-anchor relayers, webhook delivery with SSRF/HMAC safeguards, transactional outbox, RLS policies, and invariant triggers (`prisma/migrations/0001_init`–`0004_invariants`).
- Admin Safe handover utility in `web3/scripts/handover-admin.ts`.

### Changed

- Moved Vite React frontend files (`src/`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.js`) from repository root into `frontend/`.
- Scoped backend MVP directly to escrows, creators, and participants (removing `Organization`, `Membership`, `OrganizationBilling`, `X-Org-Id`, and `/orgs/**` routes), with per-escrow `autoResolveEnabled` consent.
- Updated `web3/contracts/MilestoneEscrow.sol` (`_validateAllocation`) to enforce exact frozen balance conservation (`freelancerAmount <= frozen` and `clientAmount == frozen - freelancerAmount`).
- Updated `web3/scripts/deploy.ts` to grant `EVIDENCE_ANCHOR_ROLE` and remove the unsafe deployer address fallback for `AUTOMATION_ROLE`.
- Updated `.gitignore` to ignore `dist/`, `.next/`, `*.tsbuildinfo`, `.env.*` (preserving `.env.example`), and `npm-debug.log*`.
- Updated `README.md` structure and frontend paths to point to `frontend/` and `backend/`.

### Validation

- `frontend/`: `npm run typecheck` and `npm run build` — passed.
- `backend/`: `npx prisma validate`, `npm run typecheck`, `npm run lint`, `npm test` (5 files, 17 tests), and `npm run build` — passed.
- `web3/`: `npx hardhat compile` and `npx hardhat test` (46 tests) — passed prior to backend/docs edits (no contract edits afterward).
- Live PostgreSQL/Redis/MinIO migrations, seed, and integration tests were not executed in the offline sandbox environment.

## 2026-11-28 — Dedicated role page modules

### Added

- Dedicated TypeScript page components and role-specific page data for every Organization Admin, Client, and Freelancer dashboard route in the sitemap.
- Separate Admin Payments route alongside Escrow.

### Changed

- Replaced the shared role-and-page conditional view with page components that reuse a presentation frame.
- Kept the sitemap's Super Admin and restricted operations consoles out of the three-role scope.

### Validation

- `npm run typecheck` — passed.
- `npm run build` — passed.

## 2026-11-28 — Role-based TypeScript frontend

### Added

- Separate Organization Admin, Client, and Freelancer applications under `src/roles/`, with direct role routes and role-specific section URLs.
- TypeScript configuration, frontend typecheck command, typed role navigation, and role workspace views based on the dashboard sitemap.
- A visible demo-data label and preview-only workflow actions.

### Changed

- Migrated frontend source files and local dashboard data from JavaScript/JSX to TypeScript/TSX.
- Removed dashboard role-switch controls.
- Expanded role navigation for projects, agreements, milestones, reviews or submissions, funding and earnings, disputes, records, and settings.
- Clarified that client milestone approval is separate from settlement authorization.

### Validation

- `npm run typecheck` — passed.
- `npm run build` — passed.
- Live browser verification could not run because the sandbox denied the Vite local port bind and no Reticle browser session was connected.
