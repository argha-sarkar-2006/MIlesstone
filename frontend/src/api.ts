import type { DashboardRole } from "./data/navigationData";

const RAW_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.DEV ? "" : RAW_BASE;

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export type DashboardLink = {
  role: "admin" | "client" | "freelancer" | "arbiter" | "signer" | "platform_admin";
  label: string;
  frontendPath: string;
  apiOverviewPath: string;
};

export type AuthSessionData = {
  user: {
    id: string;
    name: string | null;
    email: string | null;
    role: "ADMIN" | "CLIENT" | "FREELANCER";
  };
  platformRoles: Array<{ id: string; role: string; walletAddress: string | null }>;
  wallets: Array<{ id: string; address: string; chainId: number; verifiedAt: string }>;
  availableDashboards: DashboardLink[];
  session?: { expiresAt: string };
};

export type SingleLoginPayload =
  | { provider: "password"; email: string; password: string }
  | { provider: "token"; email: string; token: string }
  | { provider: "siwe"; message: string; signature: string; role?: "CLIENT" | "FREELANCER" };

export type PreparedTxResponse = {
  intentId: string;
  action: string;
  tx: {
    chainId: number;
    to: string;
    data: string;
    value: string;
  };
  call: {
    functionName: string;
    args: unknown[];
  };
  expectedFrom: string;
  gasEstimate: string;
  chainDeadlineUnix: number | null;
  expiresAt: string;
  isTestnet: boolean;
};

export type LiveDashboardMetric = {
  label: string;
  value: string;
  note: string;
};

export type LiveDashboardRecord = {
  id: string;
  primary: string;
  secondary: string;
  status: string;
  amount?: string;
  detail?: string;
  href?: string;
};

export type LiveDashboardPageData = {
  role: DashboardRole;
  page: string;
  title: string;
  description: string;
  frontendPath: string;
  apiPath: string;
  actionEndpoints: string[];
  metrics: LiveDashboardMetric[];
  records: LiveDashboardRecord[];
};

export type LiveDashboardOverviewData = {
  role: DashboardRole;
  kpis: LiveDashboardMetric[];
  activeEscrows: Array<{
    id: string;
    title: string;
    status: string;
    rail?: string;
    currency?: string;
    providerEscrowRef?: string | null;
    totalAmountWei: string;
    milestoneCount: number;
    completedMilestones: number;
    autoResolveEnabled: boolean;
    createdAt: string;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    kind: string;
    status: string;
    escrowId: string;
    escrowTitle: string;
    milestoneTitle: string | null;
    dueAt: string;
  }>;
  openDisputes: Array<{
    id: string;
    escrowId: string;
    escrowTitle: string;
    milestoneIndex: number;
    status: string;
    onChainTier: string;
    frozenAmountWei: string;
    currency?: string;
    openedAt: string;
  }>;
  recentPayments: Array<{
    id: string;
    escrowId: string;
    escrowTitle: string;
    kind: string;
    status: string;
    rail?: string;
    currency?: string;
    providerPaymentId?: string | null;
    amountWei: string;
    createdAt: string;
  }>;
  recentNotifications: Array<{
    id: string;
    type: string;
    title: string;
    readAt: string | null;
    createdAt: string;
  }>;
};

export type EscrowDetailData = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  rail?: "TESTNET_SEPOLIA" | "TESTNET_LOCAL" | "PROVIDER_INR";
  currency?: "ETH" | "INR";
  isTestnet?: boolean;
  providerEscrowRef?: string | null;
  providerOrderStatus?: string | null;
  version: number;
  termsHash: string | null;
  totalAmount?: string;
  totalWei?: string;
  onChainEscrowId?: string | null;
  chain?: {
    chainEscrowId?: string | null;
  };
  autoResolveEnabled: boolean;
  participants: Array<{
    id?: string;
    userId: string;
    name?: string | null;
    role: string;
    walletAddress: string | null;
    payoutBeneficiaryId?: string | null;
    termsAcceptedAt?: string | null;
  }>;
  milestones: Array<{
    id: string;
    index: number;
    title: string;
    status: string;
    amount?: string;
    amountWei?: string;
  }>;
};

export type MilestoneDetailData = {
  id: string;
  escrowId: string;
  index: number;
  title: string;
  description: string | null;
  status: string;
  currency?: "ETH" | "INR";
  rejections: number;
  amount: string;
  proofCid: string | null;
  submissions: Array<{
    id: string;
    attempt: number;
    status: string;
    manifestCid: string | null;
    notes: string | null;
    createdAt: string;
  }>;
  dispute: { id: string; status: string; onChainTier: string } | null;
};

export type DisputeDetailData = {
  id: string;
  escrowId: string;
  milestoneId: string;
  milestoneIndex: number;
  status: string;
  currency?: "ETH" | "INR";
  onChainTier: string;
  frozenAmount: string;
  negotiationEndsAt: string | null;
  offers: Array<{
    id: string;
    status: string;
    proposedByRole: string;
    freelancerAmount: string;
    clientAmount: string;
  }>;
};

export type ProviderBeneficiaryData = {
  id: string;
  cashfreeBeneficiaryId: string;
  beneficiaryName: string;
  accountLast4: string | null;
  ifsc: string | null;
  vpa: string | null;
  status: string;
};

export type PayoutsSummaryData = {
  balances: Array<{
    walletId: string;
    walletAddress: string;
    deploymentId: string;
    chainId: number;
    contractAddress: string;
    claimableWei: string;
    isTestnet: boolean;
  }>;
  beneficiary?: ProviderBeneficiaryData | null;
  payments: Array<{
    id: string;
    escrowId: string;
    escrowTitle: string;
    kind: string;
    status: string;
    statusLabel: string;
    amountWei: string;
    rail: string;
    currency?: string;
    providerPaymentId?: string | null;
    isTestnet: boolean;
  }>;
};

export function formatMoneyMinor(
  minorStr: string | undefined,
  currency?: string,
  rail?: string
): string {
  const raw = minorStr ?? "0";
  if (currency === "INR" || rail === "PROVIDER_INR") {
    const paise = BigInt(raw);
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = (abs / 100n).toLocaleString("en-IN");
    const frac = abs % 100n;
    return `${neg ? "-" : ""}₹${whole}.${frac.toString().padStart(2, "0")}`;
  }
  return `${raw} wei`;
}

export function inrRupeesToPaise(rupeesInput: string): string {
  const clean = rupeesInput.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    throw new Error("Enter a valid INR amount (e.g. 500 or 1250.50)");
  }
  const [whole, frac = ""] = clean.split(".");
  return (BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"))).toString();
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (method !== "GET" && method !== "HEAD") {
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (!headers.has("Idempotency-Key")) headers.set("Idempotency-Key", makeIdempotencyKey());
  }

  const url = path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    ...init,
    method,
    headers,
    credentials: "include",
  });

  const body = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { code?: string; message?: string } }
    | null;

  if (!res.ok || !body || body.ok === false) {
    const code = body && body.ok === false ? body.error?.code ?? "HTTP_ERROR" : "HTTP_ERROR";
    const msg = body && body.ok === false ? body.error?.message ?? `Request failed (${res.status})` : `Request failed (${res.status})`;
    throw new ApiClientError(code, msg, res.status);
  }
  return body.data;
}

// ── Auth & Identity ──
export async function authChallenge(address: string) {
  return apiRequest<{ provider: "siwe"; nonce: string; message: string; expiresAt: string }>("/api/v1/auth/challenge", {
    method: "POST",
    body: JSON.stringify({ provider: "siwe", address }),
  });
}

export async function authEmailChallenge(email: string) {
  return apiRequest<{ provider: "email"; sent: boolean; expiresAt: string; devToken?: string }>(
    "/api/v1/auth/challenge",
    {
      method: "POST",
      body: JSON.stringify({ provider: "email", email }),
    }
  );
}

export async function authRegister(input: {
  name: string;
  email: string;
  password: string;
  role: "CLIENT" | "FREELANCER";
}) {
  return apiRequest<AuthSessionData>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function authLogin(payload: SingleLoginPayload) {
  return apiRequest<AuthSessionData>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function authLogout() {
  return apiRequest<{ loggedOut: boolean }>("/api/v1/auth/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function fetchAuthSession() {
  return apiRequest<AuthSessionData>("/api/v1/auth/session");
}

export async function issueWalletSiweNonce(address: string) {
  return apiRequest<{ nonce: string; message: string; expiresAt: string }>("/api/v1/wallets/siwe/nonce", {
    method: "POST",
    body: JSON.stringify({ address }),
  });
}

export async function verifyWalletSiwe(message: string, signature: string) {
  return apiRequest<{ id: string; address: string; chainId: number; verifiedAt: string }>("/api/v1/wallets/siwe/verify", {
    method: "POST",
    body: JSON.stringify({ message, signature }),
  });
}

// ── Dashboards ──
export async function fetchDashboardIndex() {
  return apiRequest<{
    summary: { escrowCount: number; unreadNotifications: number; openDisputes: number; linkedWallets: number };
    dashboards: Record<DashboardRole, Array<{ role: DashboardRole; page: string; title: string; apiPath: string }>>;
  }>("/api/v1/dashboard");
}

export async function fetchDashboardOverview(role: DashboardRole) {
  return apiRequest<LiveDashboardOverviewData>(`/api/v1/dashboard/${role}/overview`);
}

export async function fetchDashboardPage(role: DashboardRole, page: string) {
  return apiRequest<LiveDashboardPageData>(`/api/v1/dashboard/${role}/pages/${encodeURIComponent(page)}`);
}

// ── Escrows & Invitations ──
export async function listEscrows() {
  const result = await apiRequest<{
    items: Array<{ id: string; title: string; status: string }>;
    nextCursor: string | null;
  }>("/api/v1/escrows");
  return result.items;
}

export async function createEscrowDraft(input: {
  title: string;
  description?: string;
  rail?: "TESTNET_SEPOLIA" | "TESTNET_LOCAL" | "PROVIDER_INR";
  freelancerMode?: "NAMED" | "OPEN_INVITE";
  autoResolveEnabled?: boolean;
  workWindowSeconds: number;
  reviewWindowSeconds: number;
  milestones: Array<{
    title: string;
    description?: string;
    amountWei: string;
    acceptanceCriteria: Array<{
      id: string;
      text: string;
      kind: "OBJECTIVE" | "SUBJECTIVE";
      checkMethod: { type: "FILE_PRESENT"; mime: string } | { type: "FILE_COUNT_MIN"; n: number } | null;
    }>;
  }>;
}) {
  return apiRequest<{ id: string; title: string; status: string; rail?: string; currency?: string }>("/api/v1/escrows", {
    method: "POST",
    body: JSON.stringify({ ...input, client: { self: true } }),
  });
}

export async function fetchEscrowDetail(escrowId: string) {
  return apiRequest<EscrowDetailData>(`/api/v1/escrows/${escrowId}`);
}

export async function acceptEscrowTerms(escrowId: string, version: number, termsHash?: string) {
  return apiRequest<{ status: string }>(`/api/v1/escrows/${escrowId}/terms/accept`, {
    method: "POST",
    body: JSON.stringify({ version, ...(termsHash ? { termsHash } : {}) }),
  });
}

export async function prepareEscrowTx(
  escrowId: string,
  action: "fund" | "accept" | "cancel" | "claim-refund",
  walletId: string
) {
  return apiRequest<PreparedTxResponse>(`/api/v1/escrows/${escrowId}/${action}/prepare`, {
    method: "POST",
    body: JSON.stringify({ walletId }),
  });
}

export async function discardEscrow(escrowId: string) {
  return apiRequest<{ status: string }>(`/api/v1/escrows/${escrowId}/discard`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export type CaseChainRecordKind =
  | "EVIDENCE_ANCHOR"
  | "DISPUTE_OPEN"
  | "DISPUTE_RULING"
  | "PAYOUT_RECORD";

export type CaseChainRecordData = {
  id: string;
  kind: CaseChainRecordKind;
  milestoneIndex: number;
  status: string;
  caseId: string;
  args: Record<string, string | number>;
  txHash: string | null;
  contractAddress: string | null;
  blockNumber: string | null;
  explorerUrl: string | null;
  createdAt: string;
};

export type EscrowCaseRecordsResponse = {
  contract: string | null;
  records: CaseChainRecordData[];
};

export async function fetchEscrowCaseRecords(escrowId: string) {
  return apiRequest<EscrowCaseRecordsResponse>(`/api/v1/escrows/${escrowId}/case-records`);
}

export async function inviteEscrowParticipant(
  escrowId: string,
  input: { role: "CLIENT" | "FREELANCER"; email?: string; name?: string }
) {
  return apiRequest<{
    invitationId: string;
    token: string;
    shareUrl?: string;
    expiresAt: string;
    emailSent?: boolean;
    clientProvisioned?: boolean;
  }>(`/api/v1/escrows/${escrowId}/invitations`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function previewInvitation(token: string) {
  return apiRequest<{
    id: string;
    purpose: string;
    escrowId: string | null;
    email: string | null;
    expiresAt: string;
  }>(`/api/v1/invitations/${encodeURIComponent(token)}`);
}

export async function acceptInvitation(token: string, walletId?: string) {
  return apiRequest<{ accepted: boolean; escrowId: string | null }>(
    `/api/v1/invitations/${encodeURIComponent(token)}/accept`,
    { method: "POST", body: JSON.stringify(walletId ? { walletId } : {}) }
  );
}

// ── Milestones, Evidence & Disputes ──
export async function fetchMilestoneDetail(milestoneId: string) {
  return apiRequest<MilestoneDetailData>(`/api/v1/milestones/${milestoneId}`);
}

export async function prepareMilestoneDecision(
  milestoneId: string,
  action: "approve" | "request-revision" | "dispute",
  payload: { walletId: string; reasonCode?: string; reason?: string }
) {
  return apiRequest<PreparedTxResponse>(`/api/v1/milestones/${milestoneId}/${action}/prepare`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createMilestoneObjection(milestoneId: string, reason: string) {
  return apiRequest<{ id: string }>(`/api/v1/milestones/${milestoneId}/objection`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function createMilestoneSubmission(
  milestoneId: string,
  input: { notes?: string; evidenceVersionIds: string[] }
) {
  // The API wraps the row: { submission: { id, attempt, manifestCid, merkleRoot } }.
  const res = await apiRequest<{
    submission: { id: string; attempt: number; manifestCid: string; merkleRoot: string | null };
  }>(`/api/v1/milestones/${milestoneId}/submissions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.submission;
}

export async function prepareSubmitProof(milestoneId: string, submissionId: string, walletId: string) {
  return apiRequest<PreparedTxResponse>(`/api/v1/milestones/${milestoneId}/submit/prepare`, {
    method: "POST",
    body: JSON.stringify({ submissionId, walletId }),
  });
}

export async function requestEvidenceUpload(input: {
  target: { milestoneId: string } | { disputeId: string };
  filename: string;
  mime: string;
  size: number;
  sha256?: string;
}) {
  return apiRequest<{
    evidenceId: string;
    versionId: string;
    version: number;
    url: string;
    fields: Record<string, string>;
    expiresAt: string;
  }>("/api/v1/evidence/uploads", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadToPresignedUrl(url: string, fields: Record<string, string>, file: File) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  form.append("file", file);
  const res = await fetch(url, { method: "POST", body: form });
  if (!res.ok) {
    throw new Error(`Storage upload failed (HTTP ${res.status})`);
  }
}

export async function confirmEvidenceUpload(versionId: string) {
  // The API returns { versionId, status }; expose it as `id` for callers.
  const res = await apiRequest<{ versionId: string; status: string }>(`/api/v1/evidence/${versionId}/confirm`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return { id: res.versionId, status: res.status };
}

export async function getEvidenceVersion(versionId: string) {
  return apiRequest<{
    id: string;
    version: number;
    status: string;
    originalFilename: string;
    declaredMime: string;
    sha256: string | null;
    suspicious: boolean;
  }>(`/api/v1/evidence/${versionId}`);
}

export async function getEvidenceDownloadUrl(versionId: string, reason = "dashboard_view") {
  return apiRequest<{ url: string; expiresInSeconds: number }>(
    `/api/v1/evidence/${versionId}/download-url?reason=${encodeURIComponent(reason)}`
  );
}

export async function fetchDisputeDetail(disputeId: string) {
  return apiRequest<DisputeDetailData>(`/api/v1/disputes/${disputeId}`);
}

export async function prepareProposeOffer(disputeId: string, walletId: string, freelancerAmountWei: string) {
  return apiRequest<PreparedTxResponse>(`/api/v1/disputes/${disputeId}/offers/prepare`, {
    method: "POST",
    body: JSON.stringify({ walletId, freelancerAmountWei }),
  });
}

export async function prepareAcceptOffer(disputeId: string, offerId: string, walletId: string) {
  return apiRequest<PreparedTxResponse>(`/api/v1/disputes/${disputeId}/offers/${offerId}/accept/prepare`, {
    method: "POST",
    body: JSON.stringify({ walletId }),
  });
}

// ── Chain Intent Execution, Notifications, Keys, Webhooks & Payouts ──
export async function submitChainIntent(intentId: string, txHash: string) {
  return apiRequest<{ status: string; txHash: string }>(`/api/v1/chain/intents/${intentId}/submit`, {
    method: "POST",
    body: JSON.stringify({ txHash }),
  });
}

export async function sendPreparedTransaction(prepared: PreparedTxResponse): Promise<string> {
  if (!window.ethereum) {
    throw new Error("No EVM browser wallet connected. Connect MetaMask to broadcast on-chain transactions.");
  }
  const valueHex = `0x${BigInt(prepared.tx.value || "0").toString(16)}`;
  const txHash = (await window.ethereum.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: prepared.expectedFrom,
        to: prepared.tx.to,
        data: prepared.tx.data,
        value: valueHex,
      },
    ],
  })) as string;
  await submitChainIntent(prepared.intentId, txHash);
  return txHash;
}

export async function fetchMyPayouts() {
  return apiRequest<PayoutsSummaryData>("/api/v1/payouts/me");
}

export async function prepareWithdraw(walletId: string, deploymentId: string) {
  return apiRequest<PreparedTxResponse>("/api/v1/withdrawals/prepare", {
    method: "POST",
    body: JSON.stringify({ walletId, deploymentId }),
  });
}

export async function markNotificationRead(notificationId: string) {
  return apiRequest<{ readAt: string }>(`/api/v1/notifications/${notificationId}/read`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function createApiKey(input: { name: string; scopes: string[] }) {
  return apiRequest<{ id: string; prefix: string; secret: string }>("/api/v1/api-keys", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function createWebhookEndpoint(input: { url: string; events?: string[]; description?: string }) {
  return apiRequest<{ endpoint: { id: string; url: string }; secret: string }>("/api/v1/webhook-endpoints", {
    method: "POST",
    body: JSON.stringify({ events: [], ...input }),
  });
}

// ── Cashfree Sandbox INR Rail ──
export async function fetchMyBeneficiary() {
  return apiRequest<ProviderBeneficiaryData | null>("/api/v1/payouts/beneficiary");
}

export async function registerMyBeneficiary(input: {
  beneficiaryName: string;
  email?: string;
  phone: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  vpa?: string;
}) {
  return apiRequest<ProviderBeneficiaryData>("/api/v1/payouts/beneficiary", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fundProviderEscrow(
  escrowId: string,
  input: { returnUrl?: string; customerPhone?: string } = {}
) {
  return apiRequest<{
    orderId: string;
    cfOrderId: string;
    paymentSessionId: string;
    orderStatus: string;
    amountPaise: string;
    amountInr: number;
    environment: "sandbox" | "production";
  }>(`/api/v1/escrows/${escrowId}/provider/fund`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function verifyProviderEscrowFunding(escrowId: string) {
  return apiRequest<{
    paid: boolean;
    orderId: string;
    cfOrderId: string;
    orderStatus: string;
    escrowStatus: string;
  }>(`/api/v1/escrows/${escrowId}/provider/verify-funding`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function acceptProviderEscrow(escrowId: string) {
  return apiRequest<{ status: string; activeMilestoneId: string }>(
    `/api/v1/escrows/${escrowId}/provider/accept`,
    { method: "POST", body: JSON.stringify({}) }
  );
}

export async function submitProviderMilestone(
  milestoneId: string,
  input: { notes?: string; evidenceVersionIds?: string[] }
) {
  return apiRequest<{ status: string; submissionId: string; attempt: number }>(
    `/api/v1/milestones/${milestoneId}/provider/submit`,
    { method: "POST", body: JSON.stringify(input) }
  );
}

export async function decideProviderMilestone(
  milestoneId: string,
  action: "approve" | "request-revision" | "dispute",
  input: { reasonCode?: string; reason?: string } = {}
) {
  return apiRequest<{ status: string; settlementRef?: string; disputeId?: string }>(
    `/api/v1/milestones/${milestoneId}/provider/${action}`,
    { method: "POST", body: JSON.stringify(input) }
  );
}

export async function resolveProviderDispute(
  disputeId: string,
  input: { freelancerAmountPaise: string; resolutionSummary: string }
) {
  return apiRequest<{ status: string; settlementRef: string; freelancerAmountPaise: string; clientAmountPaise: string }>(
    `/api/v1/disputes/${disputeId}/provider/resolve`,
    { method: "POST", body: JSON.stringify(input) }
  );
}
