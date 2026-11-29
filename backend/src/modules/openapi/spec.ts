import { DASHBOARD_CATALOG, type DashboardRole } from "@/modules/dashboard";

type JsonSchema = Record<string, unknown>;

type OpSpec = {
  tags: string[];
  summary: string;
  description?: string;
  operationId: string;
  security?: Array<Record<string, string[]>>;
  parameters?: Array<{
    name: string;
    in: "path" | "query" | "header";
    required?: boolean;
    description?: string;
    schema: JsonSchema;
  }>;
  requestBody?: {
    required?: boolean;
    description?: string;
    schema: JsonSchema;
    example?: unknown;
  };
  responses: Record<
    string,
    {
      description: string;
      schema?: JsonSchema;
    }
  >;
};

const envelopeRef = { $ref: "#/components/schemas/SuccessEnvelope" };
const errorRef = { $ref: "#/components/schemas/ErrorEnvelope" };
const sessionSecurity: Array<Record<string, string[]>> = [{ SessionCookie: [] }];
const sessionOrApiKeySecurity: Array<Record<string, string[]>> = [{ SessionCookie: [] }, { ApiKeyBearer: [] }];

const idempotencyHeader = {
  name: "Idempotency-Key",
  in: "header" as const,
  required: true,
  description: "Unique UUID/token for idempotent mutation replay protection",
  schema: { type: "string", minLength: 8, maxLength: 128 },
};

const uuidParam = (name = "id", description = "Resource UUID") => ({
  name,
  in: "path" as const,
  required: true,
  description,
  schema: { type: "string", format: "uuid" },
});

const paginationParams = [
  { name: "limit", in: "query" as const, schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
  { name: "cursor", in: "query" as const, schema: { type: "string" } },
];

function stdResponses(okStatus = "200", okDesc = "Success", schema: JsonSchema = envelopeRef) {
  return {
    [okStatus]: { description: okDesc, schema },
    "400": { description: "Bad request / missing required header", schema: errorRef },
    "401": { description: "Authentication or step-up required", schema: errorRef },
    "403": { description: "Forbidden for current role or scope", schema: errorRef },
    "422": { description: "Validation failed", schema: errorRef },
  };
}

function toOpenApiOp(op: OpSpec) {
  const responses: Record<string, unknown> = {};
  for (const [code, r] of Object.entries(op.responses)) {
    responses[code] = {
      description: r.description,
      content: r.schema ? { "application/json": { schema: r.schema } } : undefined,
    };
  }
  return {
    tags: op.tags,
    summary: op.summary,
    ...(op.description ? { description: op.description } : {}),
    operationId: op.operationId,
    ...(op.security ? { security: op.security } : {}),
    ...(op.parameters ? { parameters: op.parameters } : {}),
    ...(op.requestBody
      ? {
          requestBody: {
            required: op.requestBody.required ?? true,
            ...(op.requestBody.description ? { description: op.requestBody.description } : {}),
            content: {
              "application/json": {
                schema: op.requestBody.schema,
                ...(op.requestBody.example !== undefined ? { example: op.requestBody.example } : {}),
              },
            },
          },
        }
      : {}),
    responses,
  };
}

function buildDashboardPagePaths(): Record<string, Record<string, unknown>> {
  const paths: Record<string, Record<string, unknown>> = {};
  const roleTagMap: Record<DashboardRole, string> = {
    admin: "Dashboard · Admin Pages",
    client: "Dashboard · Client Pages",
    freelancer: "Dashboard · Freelancer Pages",
  };

  for (const role of ["admin", "client", "freelancer"] as const) {
    paths[`/api/v1/dashboard/${role}/overview`] = {
      get: toOpenApiOp({
        tags: ["Dashboard · Overview & Index", roleTagMap[role]],
        summary: `Get ${role} dashboard overview`,
        description: `Returns KPIs, escrows, upcoming deadlines, open disputes, recent payments, and notifications for the ${role} role.`,
        operationId: `getDashboard_${role}_overview`,
        security: sessionOrApiKeySecurity,
        responses: stdResponses("200", `${role} overview payload`, { $ref: "#/components/schemas/DashboardOverviewResponse" }),
      }),
    };

    for (const meta of DASHBOARD_CATALOG[role]) {
      if (meta.page === "overview") continue;
      paths[meta.apiPath] = {
        get: toOpenApiOp({
          tags: [roleTagMap[role]],
          summary: `${role.toUpperCase()} Page: ${meta.title}`,
          description: `${meta.description}\n\nFrontend route: \`${meta.frontendPath}\`\nRelated write/action endpoints: ${meta.actionEndpoints.join(", ")}`,
          operationId: `getDashboard_${role}_page_${meta.page}`,
          security: sessionOrApiKeySecurity,
          responses: stdResponses("200", `${meta.title} page metrics and records`, { $ref: "#/components/schemas/DashboardPageResponse" }),
        }),
      };
    }
  }

  return paths;
}

export function buildOpenApiDocument(serverUrl?: string) {
  const basePaths: Record<string, Record<string, OpSpec>> = {
    "/api/v1/health": {
      get: {
        tags: ["System & Ops"],
        summary: "Public health check (PostgreSQL & Redis)",
        operationId: "getHealth",
        responses: {
          "200": { description: "Healthy", schema: envelopeRef },
          "503": { description: "Dependency degraded", schema: errorRef },
        },
      },
    },
    "/api/v1/openapi.json": {
      get: {
        tags: ["System & Ops"],
        summary: "OpenAPI 3.0.3 specification document",
        operationId: "getOpenApiSpec",
        responses: { "200": { description: "OpenAPI JSON" } },
      },
    },

    // ── Single versioned POST login & session lifecycle ──
    "/api/v1/auth/challenge": {
      post: {
        tags: ["Auth & Login"],
        summary: "Issue SIWE or Email verification login challenge before POST /api/v1/auth/login",
        description:
          "Supports `provider: 'siwe'` (issues Redis 5-minute nonce + EIP-4361 message) and `provider: 'email'` (issues 15-minute VerificationToken code sent via SMTP when enabled).",
        operationId: "postAuthChallenge",
        requestBody: {
          schema: {
            oneOf: [
              {
                type: "object",
                required: ["provider", "address"],
                properties: {
                  provider: { type: "string", enum: ["siwe"] },
                  address: { $ref: "#/components/schemas/EvmAddress" },
                },
              },
              {
                type: "object",
                required: ["provider", "email"],
                properties: {
                  provider: { type: "string", enum: ["email"] },
                  email: { type: "string", format: "email" },
                },
              },
            ],
          },
          example: { provider: "siwe", address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" },
        },
        responses: stdResponses("200", "Login challenge issued"),
      },
    },
    "/api/v1/auth/register": {
      post: {
        tags: ["Auth & Login"],
        summary: "Register a new Client or Freelancer account with email & password",
        description:
          "Creates a User with scrypt-hashed password and accountRole ('CLIENT' or 'FREELANCER'), creates a 7-day session, and sets the HTTP-only session cookie.",
        operationId: "postAuthRegister",
        requestBody: {
          schema: {
            type: "object",
            required: ["name", "email", "password"],
            properties: {
              name: { type: "string", minLength: 2, maxLength: 120 },
              email: { type: "string", format: "email" },
              password: { type: "string", minLength: 8, maxLength: 128 },
              role: { type: "string", enum: ["CLIENT", "FREELANCER"], default: "CLIENT" },
            },
          },
        },
        responses: stdResponses("201", "Account created and signed in", { $ref: "#/components/schemas/LoginResponse" }),
      },
    },
    "/api/v1/auth/login": {
      post: {
        tags: ["Auth & Login"],
        summary: "Single unified POST login endpoint (all roles & dashboards)",
        description:
          "Versioned single login endpoint under /api/v1/auth/login. Sets the HTTP-only session cookie (`authjs.session-token` / `__Secure-authjs.session-token`) and returns user profile (with locked `role`), active platform roles, linked wallets, and accessible dashboards. Supports `provider: 'password'`, `provider: 'siwe'`, and `provider: 'token'`.",
        operationId: "postSingleLogin",
        requestBody: {
          schema: { $ref: "#/components/schemas/SingleLoginRequest" },
          example: { provider: "password", email: "client@milestonelock.local", password: "Milestone@123" },
        },
        responses: stdResponses("200", "Authenticated session created", { $ref: "#/components/schemas/LoginResponse" }),
      },
    },
    "/api/v1/auth/logout": {
      post: {
        tags: ["Auth & Login"],
        summary: "Revoke active session and clear session cookie",
        operationId: "postAuthLogout",
        security: sessionSecurity,
        responses: stdResponses("200", "Logged out"),
      },
    },
    "/api/v1/auth/session": {
      get: {
        tags: ["Auth & Login"],
        summary: "Inspect current authenticated session, roles, wallets, and dashboards",
        operationId: "getAuthSession",
        security: sessionSecurity,
        responses: stdResponses("200", "Current session details"),
      },
    },
    "/api/v1/me": {
      get: {
        tags: ["Auth & Login"],
        summary: "Get current authenticated user profile, roles, wallets, and dashboards",
        operationId: "getMe",
        security: sessionSecurity,
        responses: stdResponses("200", "User profile"),
      },
    },

    // ── Dashboard index ──
    "/api/v1/dashboard": {
      get: {
        tags: ["Dashboard · Overview & Index"],
        summary: "Get dashboard summary counts and full page directory across admin, client, and freelancer",
        operationId: "getDashboardIndex",
        security: sessionOrApiKeySecurity,
        responses: stdResponses("200", "Dashboard catalog and summary counts"),
      },
    },

    // ── Wallets & API Keys ──
    "/api/v1/wallets": {
      get: {
        tags: ["Wallets & API Keys"],
        summary: "List SIWE-linked wallets for the current user",
        operationId: "listWallets",
        security: sessionSecurity,
        responses: stdResponses("200", "Wallet links"),
      },
    },
    "/api/v1/wallets/siwe/nonce": {
      post: {
        tags: ["Wallets & API Keys"],
        summary: "Issue authenticated SIWE nonce to link a wallet or refresh 10m step-up",
        operationId: "postWalletSiweNonce",
        security: sessionSecurity,
        requestBody: {
          schema: {
            type: "object",
            required: ["address"],
            properties: { address: { $ref: "#/components/schemas/EvmAddress" } },
          },
        },
        responses: stdResponses("200", "SIWE nonce and EIP-4361 message"),
      },
    },
    "/api/v1/wallets/siwe/verify": {
      post: {
        tags: ["Wallets & API Keys"],
        summary: "Verify signed SIWE message and link wallet to current user",
        operationId: "postWalletSiweVerify",
        security: sessionSecurity,
        requestBody: {
          schema: {
            type: "object",
            required: ["message", "signature"],
            properties: {
              message: { type: "string", minLength: 10 },
              signature: { $ref: "#/components/schemas/Signature65" },
            },
          },
        },
        responses: stdResponses("200", "Wallet verified and linked"),
      },
    },
    "/api/v1/wallets/{walletId}": {
      delete: {
        tags: ["Wallets & API Keys"],
        summary: "Unlink a wallet (blocked if referenced by active escrow)",
        operationId: "deleteWallet",
        security: sessionSecurity,
        parameters: [uuidParam("walletId", "Wallet link UUID"), idempotencyHeader],
        responses: stdResponses("200", "Wallet unlinked"),
      },
    },
    "/api/v1/api-keys": {
      get: {
        tags: ["Wallets & API Keys"],
        summary: "List API keys owned by current user",
        operationId: "listApiKeys",
        security: sessionSecurity,
        responses: stdResponses("200", "API keys"),
      },
      post: {
        tags: ["Wallets & API Keys"],
        summary: "Create a scoped API key",
        operationId: "createApiKey",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["name", "scopes"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 100 },
              scopes: { type: "array", items: { type: "string" }, minItems: 1 },
              expiresAt: { type: "string", format: "date-time" },
            },
          },
        },
        responses: stdResponses("201", "API key created (secret shown once)"),
      },
    },
    "/api/v1/api-keys/{keyId}": {
      delete: {
        tags: ["Wallets & API Keys"],
        summary: "Revoke an API key",
        operationId: "revokeApiKey",
        security: sessionSecurity,
        parameters: [uuidParam("keyId", "API key UUID"), idempotencyHeader],
        responses: stdResponses("200", "API key revoked"),
      },
    },

    // ── Escrows & Invitations ──
    "/api/v1/escrows": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "List escrows visible to caller",
        operationId: "listEscrows",
        security: sessionOrApiKeySecurity,
        parameters: [
          { name: "scope", in: "query", schema: { type: "string" } },
          { name: "status", in: "query", schema: { type: "string" } },
          ...paginationParams,
        ],
        responses: stdResponses("200", "Paginated escrows"),
      },
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Create a structured escrow draft with milestones and acceptance criteria",
        operationId: "createEscrow",
        security: sessionOrApiKeySecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["title", "client", "workWindowSeconds", "reviewWindowSeconds", "milestones"],
            properties: {
              title: { type: "string", minLength: 2, maxLength: 160 },
              description: { type: "string", maxLength: 4000 },
              projectId: { type: "string", format: "uuid" },
              client: { type: "object" },
              freelancerMode: { type: "string", enum: ["NAMED", "OPEN_INVITE"], default: "NAMED" },
              autoResolveEnabled: { type: "boolean", description: "Per-escrow AI auto-resolution consent" },
              workWindowSeconds: { type: "integer", minimum: 60 },
              reviewWindowSeconds: { type: "integer", minimum: 60 },
              milestones: {
                type: "array",
                minItems: 1,
                maxItems: 20,
                items: {
                  type: "object",
                  required: ["title", "amountWei", "acceptanceCriteria"],
                  properties: {
                    title: { type: "string" },
                    description: { type: "string" },
                    amountWei: { $ref: "#/components/schemas/WeiString" },
                    acceptanceCriteria: { type: "array", items: { type: "object" } },
                  },
                },
              },
            },
          },
        },
        responses: stdResponses("201", "Escrow draft created"),
      },
    },
    "/api/v1/escrows/{id}": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "Get escrow detail, milestones, participants, and chain state",
        operationId: "getEscrowDetail",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Escrow detail"),
      },
      patch: {
        tags: ["Escrows & Invitations"],
        summary: "Edit a DRAFT escrow",
        operationId: "patchEscrow",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["version"],
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              version: { type: "integer", minimum: 0 },
            },
          },
        },
        responses: stdResponses("200", "Updated escrow"),
      },
    },
    "/api/v1/escrows/{id}/invitations": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Invite CLIENT or FREELANCER participant to an escrow",
        operationId: "inviteEscrowParticipant",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["role"],
            properties: {
              role: { type: "string", enum: ["CLIENT", "FREELANCER"] },
              email: { type: "string", format: "email" },
            },
          },
        },
        responses: stdResponses("201", "Invitation created"),
      },
    },
    "/api/v1/escrows/{id}/terms/accept": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Accept canonical escrow terms off-chain",
        operationId: "acceptEscrowTerms",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["version"],
            properties: {
              termsHash: { $ref: "#/components/schemas/Bytes32Hex" },
              version: { type: "integer", minimum: 0 },
            },
          },
        },
        responses: stdResponses("200", "Terms accepted"),
      },
    },
    "/api/v1/escrows/{id}/fund/prepare": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Prepare createEscrow transaction calldata & intent",
        operationId: "prepareFundEscrow",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent calldata prepared"),
      },
    },
    "/api/v1/escrows/{id}/accept/prepare": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Prepare accept(id) transaction for freelancer",
        operationId: "prepareAcceptEscrow",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/escrows/{id}/cancel/prepare": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Prepare cancel(id) transaction before freelancer acceptance",
        operationId: "prepareCancelEscrow",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/escrows/{id}/claim-refund/prepare": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Prepare claimRefund(id) transaction after missed deadline + grace",
        operationId: "prepareClaimRefund",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/escrows/{id}/discard": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Discard an unfunded DRAFT/AWAITING_ACCEPTANCE escrow",
        operationId: "discardEscrow",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        responses: stdResponses("200", "Escrow discarded"),
      },
    },
    "/api/v1/escrows/{id}/chain": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "Read live on-chain MilestoneEscrow contract state snapshot",
        operationId: "getEscrowChain",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Live chain snapshot"),
      },
    },
    "/api/v1/escrows/{id}/case-records": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "List on-chain CaseRegistry evidence anchors and dispute records for an INR escrow",
        operationId: "getEscrowCaseRecords",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "On-chain CaseRegistry proof records"),
      },
    },
    "/api/v1/escrows/{id}/events": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "Get unified escrow event & chain timeline",
        operationId: "getEscrowEvents",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Timeline events"),
      },
    },
    "/api/v1/escrows/{id}/payments": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "List funding, release, and refund payment records for escrow",
        operationId: "getEscrowPayments",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Escrow payments"),
      },
    },
    "/api/v1/escrows/{id}/provider/fund": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Create Cashfree Sandbox PG Order to fund a PROVIDER_INR escrow",
        operationId: "fundProviderEscrow",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Cashfree payment_session_id and order_id"),
      },
    },
    "/api/v1/escrows/{id}/provider/verify-funding": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Verify Cashfree Sandbox PG Order PAID status and lock INR escrow",
        operationId: "verifyProviderEscrowFunding",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Cashfree order verification result"),
      },
    },
    "/api/v1/escrows/{id}/provider/accept": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Freelancer accepts funded PROVIDER_INR escrow and starts Milestone 0",
        operationId: "acceptProviderEscrow",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "INR escrow accepted and active"),
      },
    },
    "/api/v1/milestones/{id}/provider/submit": {
      post: {
        tags: ["Milestones & Evidence"],
        summary: "Freelancer submits milestone deliverables/notes on a PROVIDER_INR escrow",
        operationId: "submitProviderMilestone",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Milestone moved to SUBMITTED"),
      },
    },
    "/api/v1/milestones/{id}/provider/approve": {
      post: {
        tags: ["Milestones & Evidence"],
        summary: "Client approves INR milestone and triggers Cashfree Payouts V2 transfer",
        operationId: "approveProviderMilestone",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Cashfree Payouts transfer executed"),
      },
    },
    "/api/v1/milestones/{id}/provider/request-revision": {
      post: {
        tags: ["Milestones & Evidence"],
        summary: "Client requests revision on a SUBMITTED PROVIDER_INR milestone",
        operationId: "requestRevisionProviderMilestone",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Milestone moved to REVISION_REQUESTED"),
      },
    },
    "/api/v1/milestones/{id}/provider/dispute": {
      post: {
        tags: ["Milestones & Evidence"],
        summary: "Client opens a dispute on a SUBMITTED PROVIDER_INR milestone",
        operationId: "disputeProviderMilestone",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "INR dispute opened"),
      },
    },
    "/api/v1/disputes/{id}/provider/resolve": {
      post: {
        tags: ["Disputes & Arbitration"],
        summary: "Resolve a PROVIDER_INR dispute split via Cashfree Payouts V2 transfer + PG refund",
        operationId: "resolveProviderDispute",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "INR dispute settled via Cashfree"),
      },
    },
    "/api/v1/payouts/beneficiary": {
      get: {
        tags: ["Payouts & Withdrawals"],
        summary: "Get current user's registered Cashfree Payouts beneficiary",
        operationId: "getMyPayoutBeneficiary",
        security: sessionSecurity,
        responses: stdResponses("200", "Beneficiary profile or null"),
      },
      post: {
        tags: ["Payouts & Withdrawals"],
        summary: "Register or update bank account / UPI beneficiary in Cashfree Payouts Sandbox",
        operationId: "registerMyPayoutBeneficiary",
        security: sessionSecurity,
        responses: stdResponses("200", "Registered Cashfree beneficiary"),
      },
    },
    "/api/v1/invitations/{token}": {
      get: {
        tags: ["Escrows & Invitations"],
        summary: "Public invitation preview by token",
        operationId: "previewInvitation",
        parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
        responses: stdResponses("200", "Invitation preview"),
      },
    },
    "/api/v1/invitations/{token}/accept": {
      post: {
        tags: ["Escrows & Invitations"],
        summary: "Accept an escrow or arbiter invitation",
        operationId: "acceptInvitation",
        security: sessionSecurity,
        parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }, idempotencyHeader],
        requestBody: {
          required: false,
          schema: { type: "object", properties: { walletId: { type: "string", format: "uuid" } } },
        },
        responses: stdResponses("200", "Invitation accepted"),
      },
    },

    // ── Milestones & Submissions ──
    "/api/v1/milestones/{id}": {
      get: {
        tags: ["Milestones & Submissions"],
        summary: "Get milestone detail, submissions, and dispute status",
        operationId: "getMilestone",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Milestone detail"),
      },
      patch: {
        tags: ["Milestones & Submissions"],
        summary: "Edit milestone in a DRAFT escrow",
        operationId: "patchMilestone",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              acceptanceCriteria: { type: "array", items: { type: "object" } },
            },
          },
        },
        responses: stdResponses("200", "Updated milestone"),
      },
    },
    "/api/v1/milestones/{id}/submissions": {
      get: {
        tags: ["Milestones & Submissions"],
        summary: "List submission attempts for milestone",
        operationId: "listMilestoneSubmissions",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Submission attempts"),
      },
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Create submission from verified evidence versions & freeze Merkle manifest",
        operationId: "createMilestoneSubmission",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["evidenceVersionIds"],
            properties: {
              notes: { type: "string", maxLength: 4000 },
              evidenceVersionIds: { type: "array", items: { type: "string", format: "uuid" }, minItems: 1 },
            },
          },
        },
        responses: stdResponses("201", "Submission created"),
      },
    },
    "/api/v1/milestones/{id}/submit/prepare": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Prepare submitProof(id, cid) transaction for freelancer",
        operationId: "prepareSubmitProof",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["submissionId", "walletId"],
            properties: {
              submissionId: { type: "string", format: "uuid" },
              walletId: { type: "string", format: "uuid" },
            },
          },
        },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/milestones/{id}/approve/prepare": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Prepare approve(id) transaction for client",
        operationId: "prepareApproveMilestone",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/milestones/{id}/request-revision/prepare": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Prepare reject(id, reason) first-revision transaction",
        operationId: "prepareRequestRevision",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["walletId", "reasonCode", "reason"],
            properties: {
              walletId: { type: "string", format: "uuid" },
              reasonCode: { type: "string", enum: ["REV_SCOPE", "REV_QUALITY", "REV_INCOMPLETE", "REV_CRITERIA_UNMET", "REV_OTHER"] },
              reason: { type: "string" },
            },
          },
        },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/milestones/{id}/dispute/prepare": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Prepare reject(id, reason) second-rejection dispute escalation transaction",
        operationId: "prepareDisputeMilestone",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["walletId", "reasonCode", "reason"],
            properties: {
              walletId: { type: "string", format: "uuid" },
              reasonCode: { type: "string", enum: ["REV_SCOPE", "REV_QUALITY", "REV_INCOMPLETE", "REV_CRITERIA_UNMET", "REV_OTHER"] },
              reason: { type: "string" },
            },
          },
        },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/milestones/{id}/objection": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Record client objection blocking auto-release",
        operationId: "createMilestoneObjection",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["reason"], properties: { reason: { type: "string" } } } },
        responses: stdResponses("201", "Objection recorded"),
      },
    },
    "/api/v1/milestones/{id}/dispute-requests": {
      post: {
        tags: ["Milestones & Submissions"],
        summary: "Freelancer dispute request notification / record",
        operationId: "postFreelancerDisputeRequest",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["reason"], properties: { reason: { type: "string" } } } },
        responses: stdResponses("201", "Dispute request created"),
      },
    },

    // ── Evidence Pipeline ──
    "/api/v1/evidence/uploads": {
      post: {
        tags: ["Evidence Pipeline"],
        summary: "Request presigned S3/MinIO quarantine upload POST URL",
        operationId: "requestEvidenceUpload",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["target", "filename", "mime", "size"],
            properties: {
              target: { type: "object" },
              evidenceId: { type: "string", format: "uuid" },
              filename: { type: "string" },
              mime: { type: "string" },
              size: { type: "integer", minimum: 1 },
              sha256: { type: "string", pattern: "^[0-9a-fA-F]{64}$" },
            },
          },
        },
        responses: stdResponses("201", "Presigned upload credentials issued"),
      },
    },
    "/api/v1/evidence/{versionId}": {
      get: {
        tags: ["Evidence Pipeline"],
        summary: "Get evidence version scan/hash/extraction metadata",
        operationId: "getEvidenceVersion",
        security: sessionSecurity,
        parameters: [uuidParam("versionId", "Evidence version UUID")],
        responses: stdResponses("200", "Evidence metadata"),
      },
    },
    "/api/v1/evidence/{versionId}/confirm": {
      post: {
        tags: ["Evidence Pipeline"],
        summary: "Confirm S3 upload and enqueue quarantine malware scan + SHA-256 + extract",
        operationId: "confirmEvidenceUpload",
        security: sessionSecurity,
        parameters: [uuidParam("versionId", "Evidence version UUID"), idempotencyHeader],
        responses: stdResponses("200", "Scan job queued"),
      },
    },
    "/api/v1/evidence/{versionId}/download-url": {
      get: {
        tags: ["Evidence Pipeline"],
        summary: "Issue short-lived signed download URL and record audit access log",
        operationId: "getEvidenceDownloadUrl",
        security: sessionSecurity,
        parameters: [
          uuidParam("versionId", "Evidence version UUID"),
          { name: "reason", in: "query", schema: { type: "string" } },
        ],
        responses: stdResponses("200", "Signed download URL"),
      },
    },

    // ── Disputes & AI Review ──
    "/api/v1/disputes": {
      get: {
        tags: ["Disputes & AI Review"],
        summary: "List disputes visible to caller",
        operationId: "listDisputes",
        security: sessionSecurity,
        parameters: paginationParams,
        responses: stdResponses("200", "Paginated disputes"),
      },
    },
    "/api/v1/disputes/{id}": {
      get: {
        tags: ["Disputes & AI Review"],
        summary: "Get dispute detail, negotiation offers, evidence snapshots, and decisions",
        operationId: "getDisputeDetail",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Dispute detail"),
      },
    },
    "/api/v1/disputes/{id}/ai-review": {
      get: {
        tags: ["Disputes & AI Review"],
        summary: "List AI dispute reviews (ticket vs. policy vs. evidence) for a dispute",
        operationId: "listDisputeAIReviews",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Dispute AI reviews"),
      },
      post: {
        tags: ["Disputes & AI Review"],
        summary: "Run or queue Qwen/AI dispute assessment comparing raised ticket, policy, and evidence",
        operationId: "runDisputeAIReview",
        security: sessionOrApiKeySecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            properties: {
              ticketReason: { type: "string", maxLength: 4000 },
              policyNotes: { type: "string", maxLength: 4000 },
              mode: { type: "string", enum: ["auto", "sync", "async"], default: "auto" },
              promptVersion: { type: "string", maxLength: 64 },
            },
          },
        },
        responses: stdResponses("200", "AI dispute assessment result or queued job"),
      },
    },
    "/api/v1/disputes/{id}/offers/prepare": {
      post: {
        tags: ["Disputes & AI Review"],
        summary: "Prepare Tier 1 proposeOffer transaction",
        operationId: "prepareProposeOffer",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["walletId", "freelancerAmountWei"],
            properties: {
              walletId: { type: "string", format: "uuid" },
              freelancerAmountWei: { $ref: "#/components/schemas/WeiString" },
            },
          },
        },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/disputes/{id}/offers/{offerId}/accept/prepare": {
      post: {
        tags: ["Disputes & AI Review"],
        summary: "Prepare Tier 1 acceptOffer transaction (counterparty only)",
        operationId: "prepareAcceptOffer",
        security: sessionSecurity,
        parameters: [uuidParam("id", "Dispute UUID"), uuidParam("offerId", "Offer UUID"), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["walletId"], properties: { walletId: { type: "string", format: "uuid" } } } },
        responses: stdResponses("200", "ChainIntent prepared"),
      },
    },
    "/api/v1/disputes/{id}/offers/{offerId}/reject": {
      post: {
        tags: ["Disputes & AI Review"],
        summary: "Reject a standing negotiation offer off-chain",
        operationId: "rejectOffer",
        security: sessionSecurity,
        parameters: [uuidParam("id", "Dispute UUID"), uuidParam("offerId", "Offer UUID"), idempotencyHeader],
        requestBody: { required: false, schema: { type: "object", properties: { note: { type: "string" } } } },
        responses: stdResponses("200", "Offer rejected"),
      },
    },
    "/api/v1/disputes/{id}/ai-review/summary": {
      get: {
        tags: ["Disputes & AI Review"],
        summary: "Get Tier 2 canonical advisory AI review report & hash",
        operationId: "getDisputeAiReviewSummary",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "AI review summary"),
      },
    },
    "/api/v1/internal/disputes/{id}/ai-review": {
      get: {
        tags: ["Disputes & AI Review"],
        summary: "Super Admin: inspect all AI review attempts for dispute",
        operationId: "adminListDisputeAiReviews",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "AI review records"),
      },
      post: {
        tags: ["Disputes & AI Review"],
        summary: "Super Admin (step-up): retry queued AI review assessment",
        operationId: "adminRetryDisputeAiReview",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["reason"], properties: { reason: { type: "string", enum: ["RETRY"] } } } },
        responses: stdResponses("200", "AI review re-queued"),
      },
    },

    // ── Chain Intents & Settlements ──
    "/api/v1/chain/intents/{intentId}": {
      get: {
        tags: ["Chain Intents & Settlements"],
        summary: "Get wallet transaction ChainIntent status",
        operationId: "getChainIntent",
        security: sessionSecurity,
        parameters: [uuidParam("intentId", "ChainIntent UUID")],
        responses: stdResponses("200", "Intent state"),
      },
    },
    "/api/v1/chain/intents/{intentId}/submit": {
      post: {
        tags: ["Chain Intents & Settlements"],
        summary: "Register user-signed transaction hash for confirmation watching",
        operationId: "submitChainIntent",
        security: sessionSecurity,
        parameters: [uuidParam("intentId", "ChainIntent UUID"), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["txHash"], properties: { txHash: { $ref: "#/components/schemas/Bytes32Hex" } } } },
        responses: stdResponses("200", "Transaction registered"),
      },
    },
    "/api/v1/chain/intents/{intentId}/abandon": {
      post: {
        tags: ["Chain Intents & Settlements"],
        summary: "Abandon an unsubmitted prepared ChainIntent",
        operationId: "abandonChainIntent",
        security: sessionSecurity,
        parameters: [uuidParam("intentId", "ChainIntent UUID"), idempotencyHeader],
        responses: stdResponses("200", "Intent abandoned"),
      },
    },
    "/api/v1/settlements/{id}/execution-bundle": {
      get: {
        tags: ["Chain Intents & Settlements"],
        summary: "Fetch dual-signed resolveDispute execution bundle for settlement",
        operationId: "getSettlementExecutionBundle",
        security: sessionSecurity,
        parameters: [uuidParam()],
        responses: stdResponses("200", "Execution calldata and dual signatures"),
      },
    },
    "/api/v1/payouts/me": {
      get: {
        tags: ["Chain Intents & Settlements"],
        summary: "Get caller's credited and settled payouts across escrows",
        operationId: "getMyPayouts",
        security: sessionSecurity,
        responses: stdResponses("200", "Payout balances and history"),
      },
    },
    "/api/v1/withdrawals/prepare": {
      post: {
        tags: ["Chain Intents & Settlements"],
        summary: "Prepare MilestoneEscrow.withdraw() transaction calldata",
        operationId: "prepareWithdraw",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["walletId", "deploymentId"],
            properties: {
              walletId: { type: "string", format: "uuid" },
              deploymentId: { type: "string", format: "uuid" },
            },
          },
        },
        responses: stdResponses("200", "Withdrawal ChainIntent prepared"),
      },
    },

    // ── Arbiter Console ──
    "/api/v1/arbiter/cases": {
      get: {
        tags: ["Arbiter Console"],
        summary: "List arbiter case assignments for authenticated ARBITER",
        operationId: "listArbiterCases",
        security: sessionSecurity,
        parameters: [{ name: "status", in: "query", schema: { type: "string" } }],
        responses: stdResponses("200", "Arbiter assignments"),
      },
    },
    "/api/v1/arbiter/decisions": {
      get: {
        tags: ["Arbiter Console"],
        summary: "List historical arbitration decisions by current ARBITER",
        operationId: "listArbiterDecisions",
        security: sessionSecurity,
        responses: stdResponses("200", "Arbitration decisions"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}": {
      get: {
        tags: ["Arbiter Console"],
        summary: "Get frozen evidence snapshot & case packet for arbiter review",
        operationId: "getArbiterCase",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID")],
        responses: stdResponses("200", "Case detail packet"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}/accept": {
      post: {
        tags: ["Arbiter Console"],
        summary: "Accept assignment with conflict-of-interest attestation",
        operationId: "acceptArbiterCase",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID"), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["conflict"],
            properties: {
              conflict: {
                type: "object",
                required: ["hasConflict", "statement"],
                properties: { hasConflict: { type: "boolean" }, statement: { type: "string" } },
              },
            },
          },
        },
        responses: stdResponses("200", "Case accepted"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}/decline": {
      post: {
        tags: ["Arbiter Console"],
        summary: "Decline assignment and trigger reassignment",
        operationId: "declineArbiterCase",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID"), idempotencyHeader],
        requestBody: { schema: { type: "object", required: ["reason"], properties: { reason: { type: "string" } } } },
        responses: stdResponses("200", "Case declined"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}/late-evidence": {
      post: {
        tags: ["Arbiter Console"],
        summary: "Admit late evidence version into arbitration snapshot",
        operationId: "approveLateEvidence",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID"), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["evidenceVersionId", "reason"],
            properties: { evidenceVersionId: { type: "string", format: "uuid" }, reason: { type: "string" } },
          },
        },
        responses: stdResponses("200", "Late evidence admitted"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}/decision/draft": {
      post: {
        tags: ["Arbiter Console"],
        summary: "Draft Tier 3 ruling & compute EIP-712 digest",
        operationId: "draftArbiterDecision",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID"), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["freelancerAmountWei", "reasonCodes", "reasoning"],
            properties: {
              freelancerAmountWei: { $ref: "#/components/schemas/WeiString" },
              reasonCodes: { type: "array", items: { type: "string" }, minItems: 1 },
              reasoning: { type: "string", minLength: 10 },
            },
          },
        },
        responses: stdResponses("200", "Draft ruling & typed data"),
      },
    },
    "/api/v1/arbiter/cases/{assignmentId}/decision/sign": {
      post: {
        tags: ["Arbiter Console"],
        summary: "Submit arbiter EIP-712 signature & route to settlement signer (requires step-up)",
        operationId: "signArbiterDecision",
        security: sessionSecurity,
        parameters: [uuidParam("assignmentId", "ArbiterAssignment UUID"), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["decisionId", "signature"],
            properties: {
              decisionId: { type: "string", format: "uuid" },
              signature: { $ref: "#/components/schemas/Signature65" },
            },
          },
        },
        responses: stdResponses("200", "Ruling finalized & queued for signer"),
      },
    },

    // ── Settlement Signer Console ──
    "/api/v1/signer/settlements": {
      get: {
        tags: ["Settlement Signer Console"],
        summary: "List pending or authorized settlement instructions",
        operationId: "listSignerSettlements",
        security: sessionSecurity,
        parameters: [{ name: "status", in: "query", schema: { type: "string" } }],
        responses: stdResponses("200", "Settlement instructions"),
      },
    },
    "/api/v1/signer/settlements/{instructionId}": {
      get: {
        tags: ["Settlement Signer Console"],
        summary: "Inspect settlement instruction & separation-of-duties checklist",
        operationId: "getSignerSettlement",
        security: sessionSecurity,
        parameters: [uuidParam("instructionId", "SettlementInstruction UUID")],
        responses: stdResponses("200", "Settlement instruction detail"),
      },
    },
    "/api/v1/signer/settlements/{instructionId}/typed-data": {
      get: {
        tags: ["Settlement Signer Console"],
        summary: "Get EIP-712 typed data for settlement authorization",
        operationId: "getSignerTypedData",
        security: sessionSecurity,
        parameters: [uuidParam("instructionId", "SettlementInstruction UUID")],
        responses: stdResponses("200", "EIP-712 typed data"),
      },
    },
    "/api/v1/signer/settlements/{instructionId}/authorize": {
      post: {
        tags: ["Settlement Signer Console"],
        summary: "Authorize settlement with settlement signer EIP-712 signature (requires step-up)",
        operationId: "authorizeSettlement",
        security: sessionSecurity,
        parameters: [uuidParam("instructionId", "SettlementInstruction UUID"), idempotencyHeader],
        requestBody: {
          schema: { type: "object", required: ["signature"], properties: { signature: { $ref: "#/components/schemas/Signature65" } } },
        },
        responses: stdResponses("200", "Settlement authorized & relay queued"),
      },
    },
    "/api/v1/signer/settlements/{instructionId}/reject": {
      post: {
        tags: ["Settlement Signer Console"],
        summary: "Reject invalid settlement instruction",
        operationId: "rejectSettlement",
        security: sessionSecurity,
        parameters: [uuidParam("instructionId", "SettlementInstruction UUID"), idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["reasonCode", "note"],
            properties: {
              reasonCode: { type: "string", enum: ["SIGNATURE", "ARITHMETIC", "EXPIRED", "PROCEDURAL", "EVIDENCE_MISMATCH"] },
              note: { type: "string" },
            },
          },
        },
        responses: stdResponses("200", "Settlement rejected"),
      },
    },

    // ── Notifications & Webhooks ──
    "/api/v1/notifications": {
      get: {
        tags: ["Notifications & Webhooks"],
        summary: "List caller notifications",
        operationId: "listNotifications",
        security: sessionSecurity,
        parameters: paginationParams,
        responses: stdResponses("200", "Paginated notifications"),
      },
    },
    "/api/v1/notifications/{id}/read": {
      post: {
        tags: ["Notifications & Webhooks"],
        summary: "Mark notification as read",
        operationId: "markNotificationRead",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        responses: stdResponses("200", "Notification marked read"),
      },
    },
    "/api/v1/webhook-endpoints": {
      get: {
        tags: ["Notifications & Webhooks"],
        summary: "List user-registered webhook endpoints",
        operationId: "listWebhookEndpoints",
        security: sessionSecurity,
        responses: stdResponses("200", "Webhook endpoints"),
      },
      post: {
        tags: ["Notifications & Webhooks"],
        summary: "Register SSRF-checked HTTPS webhook endpoint",
        operationId: "createWebhookEndpoint",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["url"],
            properties: {
              url: { type: "string", format: "uri" },
              events: { type: "array", items: { type: "string" }, default: [] },
              description: { type: "string" },
            },
          },
        },
        responses: stdResponses("201", "Webhook endpoint created"),
      },
    },
    "/api/v1/webhook-endpoints/{id}/test": {
      post: {
        tags: ["Notifications & Webhooks"],
        summary: "Enqueue synthetic webhook.test delivery",
        operationId: "testWebhookEndpoint",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        responses: stdResponses("200", "Test delivery queued"),
      },
    },
    "/api/v1/provider-webhooks/{provider}": {
      post: {
        tags: ["Notifications & Webhooks"],
        summary: "Cashfree Sandbox PG & Payouts V2 HMAC-SHA256 webhook receiver",
        operationId: "postProviderWebhook",
        parameters: [{ name: "provider", in: "path", required: true, schema: { type: "string" } }],
        responses: stdResponses("200", "Webhook verified and processed"),
      },
    },

    // ── Platform Super Admin ──
    "/api/v1/admin/health": {
      get: {
        tags: ["Platform Super Admin"],
        summary: "Inspect contract deployments, chain cursors, relayer balances, and outbox lag",
        operationId: "getAdminHealth",
        security: sessionSecurity,
        responses: stdResponses("200", "Ops telemetry"),
      },
    },
    "/api/v1/admin/audit-logs": {
      get: {
        tags: ["Platform Super Admin"],
        summary: "Read append-only system & security audit log",
        operationId: "listAdminAuditLogs",
        security: sessionSecurity,
        parameters: paginationParams,
        responses: stdResponses("200", "Paginated audit logs"),
      },
    },
    "/api/v1/admin/platform-roles": {
      post: {
        tags: ["Platform Super Admin"],
        summary: "Propose ARBITER, SETTLEMENT_SIGNER, or SUPER_ADMIN role grant (step-up required)",
        operationId: "proposePlatformRole",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["userId", "role"],
            properties: {
              userId: { type: "string", format: "uuid" },
              role: { type: "string", enum: ["ARBITER", "SETTLEMENT_SIGNER", "SUPER_ADMIN"] },
              walletAddress: { $ref: "#/components/schemas/EvmAddress" },
              reason: { type: "string" },
            },
          },
        },
        responses: stdResponses("201", "Role grant proposed"),
      },
    },
    "/api/v1/admin/platform-roles/{id}/approve": {
      post: {
        tags: ["Platform Super Admin"],
        summary: "Second-person SUPER_ADMIN approval for platform role grant (step-up required)",
        operationId: "approvePlatformRole",
        security: sessionSecurity,
        parameters: [uuidParam(), idempotencyHeader],
        responses: stdResponses("200", "Role grant activated"),
      },
    },
    "/api/v1/admin/arbiters": {
      post: {
        tags: ["Platform Super Admin"],
        summary: "Register verified on-chain ARBITER_ROLE profile from active grant",
        operationId: "createArbiterProfile",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["grantId", "displayName"],
            properties: {
              grantId: { type: "string", format: "uuid" },
              displayName: { type: "string" },
              languages: { type: "array", items: { type: "string" } },
              qualifications: { type: "string" },
            },
          },
        },
        responses: stdResponses("201", "Arbiter profile created"),
      },
    },
    "/api/v1/admin/settlement-signers": {
      post: {
        tags: ["Platform Super Admin"],
        summary: "Register verified on-chain SETTLEMENT_SIGNER_ROLE profile from active grant",
        operationId: "createSettlementSignerProfile",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["grantId"],
            properties: {
              grantId: { type: "string", format: "uuid" },
              tier: { type: "string", enum: ["PRIMARY", "BACKUP"], default: "PRIMARY" },
            },
          },
        },
        responses: stdResponses("201", "Settlement signer profile created"),
      },
    },
    "/api/v1/admin/chain/reindex": {
      post: {
        tags: ["Platform Super Admin"],
        summary: "Reset ChainCursor and schedule indexer backfill from block",
        operationId: "postAdminReindex",
        security: sessionSecurity,
        parameters: [idempotencyHeader],
        requestBody: {
          schema: {
            type: "object",
            required: ["deploymentId", "fromBlock", "reason"],
            properties: {
              deploymentId: { type: "string", format: "uuid" },
              fromBlock: { type: "string", pattern: "^[0-9]+$" },
              reason: { type: "string" },
            },
          },
        },
        responses: stdResponses("200", "Backfill job scheduled"),
      },
    },
  };

  const formattedPaths: Record<string, Record<string, unknown>> = {};
  for (const [pathKey, methods] of Object.entries(basePaths)) {
    formattedPaths[pathKey] = {};
    for (const [method, spec] of Object.entries(methods)) {
      formattedPaths[pathKey][method] = toOpenApiOp(spec);
    }
  }

  return {
    openapi: "3.0.3",
    info: {
      title: "MilestoneLock API v1",
      version: "1.0.0",
      description:
        "MilestoneLock escrow, evidence, AI review, arbitration, and dashboard API (`/api/v1`). Uses a single unified versioned login endpoint (`POST /api/v1/auth/login`) across all user roles and dashboards (`admin`, `client`, `freelancer`, `arbiter`, `signer`, `platform_admin`).",
    },
    servers: [{ url: serverUrl ?? process.env.APP_URL ?? "http://localhost:3000", description: "MilestoneLock API v1" }],
    tags: [
      { name: "Auth & Login", description: "Unified single login (`POST /api/v1/auth/login`), SIWE challenges, logout, and session inspection" },
      { name: "Dashboard · Overview & Index", description: "Role directory and KPI/timeline overview per dashboard" },
      { name: "Dashboard · Admin Pages", description: "All 13 sub-pages + overview under `/admin/*`" },
      { name: "Dashboard · Client Pages", description: "All 11 sub-pages + overview under `/client/*`" },
      { name: "Dashboard · Freelancer Pages", description: "All 12 sub-pages + overview under `/freelancer/*`" },
      { name: "Wallets & API Keys", description: "SIWE wallet linking and scoped API keys" },
      { name: "Escrows & Invitations", description: "Escrow draft, invitations, terms, prepare/fund, and timeline endpoints" },
      { name: "Milestones & Submissions", description: "Deliverables, approvals, revisions, objections, and disputes" },
      { name: "Evidence Pipeline", description: "Private S3/MinIO uploads, scan status, and signed downloads" },
      { name: "Disputes & AI Review", description: "Tier 1 offers, Tier 2 advisory AI summaries, and admin retries" },
      { name: "Chain Intents & Settlements", description: "Client wallet transaction intents, execution bundles, payouts, and withdrawals" },
      { name: "Arbiter Console", description: "Arbiter case queue, conflict checks, late evidence, drafting, and EIP-712 signing" },
      { name: "Settlement Signer Console", description: "Independent second-signature verification and authorization" },
      { name: "Notifications & Webhooks", description: "User notifications and SSRF-checked HTTPS webhook endpoints" },
      { name: "Platform Super Admin", description: "Two-person role grants, on-chain role verification, ops health, and backfill" },
      { name: "System & Ops", description: "Health check and OpenAPI spec endpoints" },
    ],
    paths: {
      ...formattedPaths,
      ...buildDashboardPagePaths(),
    },
    components: {
      securitySchemes: {
        SessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "authjs.session-token",
          description: "HTTP-only session cookie issued by POST /api/v1/auth/login",
        },
        ApiKeyBearer: {
          type: "http",
          scheme: "bearer",
          description: "Scoped user API key created via POST /api/v1/api-keys",
        },
      },
      schemas: {
        EvmAddress: { type: "string", pattern: "^0x[0-9a-fA-F]{40}$", example: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" },
        Bytes32Hex: { type: "string", pattern: "^0x[0-9a-fA-F]{64}$" },
        Signature65: { type: "string", pattern: "^0x[0-9a-fA-F]{130}$" },
        WeiString: { type: "string", pattern: "^(0|[1-9]\\d{0,77})$", example: "5000000000000000" },
        SuccessEnvelope: {
          type: "object",
          required: ["ok", "data", "meta"],
          properties: {
            ok: { type: "boolean", enum: [true] },
            data: {},
            meta: {
              type: "object",
              required: ["requestId"],
              properties: {
                requestId: { type: "string" },
                nextCursor: { type: "string", nullable: true },
              },
            },
          },
        },
        ErrorEnvelope: {
          type: "object",
          required: ["ok", "error", "meta"],
          properties: {
            ok: { type: "boolean", enum: [false] },
            error: {
              type: "object",
              required: ["code", "message", "retryable"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                details: { type: "object" },
                retryable: { type: "boolean" },
              },
            },
            meta: {
              type: "object",
              required: ["requestId"],
              properties: { requestId: { type: "string" } },
            },
          },
        },
        SingleLoginRequest: {
          oneOf: [
            {
              type: "object",
              required: ["provider", "email", "password"],
              properties: {
                provider: { type: "string", enum: ["password"] },
                email: { type: "string", format: "email" },
                password: { type: "string", minLength: 1, maxLength: 128 },
              },
            },
            {
              type: "object",
              required: ["provider", "message", "signature"],
              properties: {
                provider: { type: "string", enum: ["siwe"] },
                message: { type: "string", minLength: 10 },
                signature: { $ref: "#/components/schemas/Signature65" },
                role: { type: "string", enum: ["CLIENT", "FREELANCER"] },
              },
            },
            {
              type: "object",
              required: ["provider", "email", "token"],
              properties: {
                provider: { type: "string", enum: ["token"] },
                email: { type: "string", format: "email" },
                token: { type: "string", minLength: 6 },
              },
            },
          ],
        },
        LoginResponse: {
          type: "object",
          required: ["ok", "data", "meta"],
          properties: {
            ok: { type: "boolean", enum: [true] },
            data: {
              type: "object",
              properties: {
                user: {
                  type: "object",
                  properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string", nullable: true },
                    email: { type: "string", nullable: true },
                  },
                },
                platformRoles: { type: "array", items: { type: "object" } },
                wallets: { type: "array", items: { type: "object" } },
                availableDashboards: { type: "array", items: { type: "object" } },
                session: {
                  type: "object",
                  properties: { expiresAt: { type: "string", format: "date-time" } },
                },
              },
            },
            meta: {
              type: "object",
              properties: { requestId: { type: "string" } },
            },
          },
        },
        DashboardOverviewResponse: {
          type: "object",
          properties: {
            ok: { type: "boolean", enum: [true] },
            data: {
              type: "object",
              properties: {
                role: { type: "string", enum: ["admin", "client", "freelancer"] },
                kpis: { type: "array", items: { type: "object" } },
                activeEscrows: { type: "array", items: { type: "object" } },
                upcomingDeadlines: { type: "array", items: { type: "object" } },
                openDisputes: { type: "array", items: { type: "object" } },
                recentPayments: { type: "array", items: { type: "object" } },
                recentNotifications: { type: "array", items: { type: "object" } },
                pages: { type: "array", items: { type: "object" } },
              },
            },
          },
        },
        DashboardPageResponse: {
          type: "object",
          properties: {
            ok: { type: "boolean", enum: [true] },
            data: {
              type: "object",
              properties: {
                role: { type: "string", enum: ["admin", "client", "freelancer"] },
                page: { type: "string" },
                title: { type: "string" },
                description: { type: "string" },
                frontendPath: { type: "string" },
                apiPath: { type: "string" },
                actionEndpoints: { type: "array", items: { type: "string" } },
                metrics: { type: "array", items: { type: "object" } },
                records: { type: "array", items: { type: "object" } },
              },
            },
          },
        },
      },
    },
  };
}
