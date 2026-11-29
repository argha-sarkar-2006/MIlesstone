import { Prisma } from "@prisma/client";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { toMoneyString } from "../../shared/money";
import { DASHBOARD_CATALOG, type DashboardPageMeta, type DashboardRole } from "./catalog";

export type DashboardMetric = {
  label: string;
  value: string;
  note: string;
};

export type DashboardRecord = {
  id: string;
  primary: string;
  secondary: string;
  status: string;
  amount?: string;
  detail?: string;
  href?: string;
};

function requireActorUserId(ctx: Ctx): string {
  if (ctx.actor.type === "USER" || ctx.actor.type === "API_KEY") {
    return ctx.actor.userId;
  }
  throw new ApiError("AUTH_REQUIRED", "Authenticated user or API key required");
}

function parseRole(role: string): DashboardRole {
  if (role === "admin" || role === "client" || role === "freelancer") return role;
  throw new ApiError("NOT_FOUND", `Unknown dashboard role '${role}'`);
}

function canAccessDashboardRole(ctx: Ctx, role: DashboardRole): boolean {
  const isAdmin = ctx.accountRole === "ADMIN" || ctx.platformRoles.includes("SUPER_ADMIN");
  if (isAdmin) return role === "admin";
  if (ctx.accountRole === "FREELANCER") return role === "freelancer";
  return role === "client";
}

function assertRoleAccess(ctx: Ctx, role: DashboardRole): void {
  if (!canAccessDashboardRole(ctx, role)) {
    throw new ApiError(
      "FORBIDDEN",
      `Account role '${ctx.accountRole}' is not authorized to access the '${role}' dashboard`
    );
  }
}

function escrowScopeWhere(role: DashboardRole, userId: string): Prisma.EscrowWhereInput {
  if (role === "client") {
    return {
      OR: [{ createdById: userId }, { participants: { some: { userId, role: "CLIENT" } } }],
    };
  }
  if (role === "freelancer") {
    return { participants: { some: { userId, role: "FREELANCER" } } };
  }
  return {
    OR: [{ createdById: userId }, { participants: { some: { userId } } }],
  };
}

/** Display a minor-unit amount: INR paise as ₹ with Indian digit grouping; ETH as wei. */
function money(v: Prisma.Decimal | bigint | null | undefined, currency: string | null | undefined): string {
  const n = v === null || v === undefined ? 0n : BigInt(toMoneyString(v));
  if (currency === "INR") {
    const neg = n < 0n;
    const a = neg ? -n : n;
    const whole = (a / 100n).toLocaleString("en-IN");
    return `${neg ? "-" : ""}₹${whole}.${(a % 100n).toString().padStart(2, "0")}`;
  }
  return `${n.toString()} wei`;
}

/** Sum amounts per currency: "₹12,500.00", or "₹12,500.00 + 3000 wei" on a mixed portfolio. */
function sumMoney(items: { amount: Prisma.Decimal | bigint | null | undefined; currency: string }[]): string {
  const inr = sumWei(items.filter((i) => i.currency === "INR").map((i) => i.amount));
  const eth = sumWei(items.filter((i) => i.currency !== "INR").map((i) => i.amount));
  const parts = [];
  if (BigInt(inr) > 0n || items.every((i) => i.currency === "INR")) parts.push(money(BigInt(inr), "INR"));
  if (BigInt(eth) > 0n) parts.push(money(BigInt(eth), "ETH"));
  return parts.join(" + ") || money(0n, "INR");
}

function sumWei(values: (Prisma.Decimal | bigint | null | undefined)[]): string {
  let total = 0n;
  for (const v of values) {
    if (v !== null && v !== undefined) total += BigInt(toMoneyString(v));
  }
  return total.toString();
}

export async function getDashboardIndex(ctx: Ctx, tx: Tx) {
  const userId = requireActorUserId(ctx);
  const [escrowCount, unreadNotifications, openDisputes, wallets] = await Promise.all([
    tx.escrow.count({ where: escrowScopeWhere("admin", userId) }),
    tx.notification.count({ where: { userId, readAt: null } }),
    tx.dispute.count({
      where: {
        status: { notIn: ["SETTLED", "CLOSED"] },
        escrow: escrowScopeWhere("admin", userId),
      },
    }),
    tx.walletLink.count({ where: { userId } }),
  ]);

  const allowedDashboards = Object.fromEntries(
    (["admin", "client", "freelancer"] as const)
      .filter((r) => canAccessDashboardRole(ctx, r))
      .map((r) => [r, DASHBOARD_CATALOG[r]])
  );

  return {
    summary: {
      escrowCount,
      unreadNotifications,
      openDisputes,
      linkedWallets: wallets,
      accountRole: ctx.accountRole,
      platformRoles: ctx.platformRoles,
    },
    dashboards: allowedDashboards,
  };
}

export async function getDashboardOverview(ctx: Ctx, tx: Tx, rawRole: string) {
  const role = parseRole(rawRole);
  const userId = requireActorUserId(ctx);
  assertRoleAccess(ctx, role);
  const where = escrowScopeWhere(role, userId);

  const [escrows, deadlines, disputes, payments, notifications] = await Promise.all([
    tx.escrow.findMany({
      where,
      include: { milestones: { orderBy: { index: "asc" } }, participants: true },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    tx.deadline.findMany({
      where: {
        status: { in: ["PENDING", "REMINDED"] },
        escrow: where,
      },
      include: { escrow: { select: { title: true } }, milestone: { select: { title: true, amount: true } } },
      orderBy: { dueAt: "asc" },
      take: 15,
    }),
    tx.dispute.findMany({
      where: {
        status: { notIn: ["SETTLED", "CLOSED"] },
        escrow: where,
      },
      include: { escrow: { select: { title: true } } },
      orderBy: { openedAt: "desc" },
      take: 10,
    }),
    tx.payment.findMany({
      where: { escrow: where },
      include: { escrow: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    tx.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const activeEscrows = escrows.filter((e) => ["FUNDED", "ACTIVE", "AWAITING_ACCEPTANCE"].includes(e.status));
  const ethEscrows = escrows.filter((e) => e.rail !== "PROVIDER_INR");
  const inrEscrows = escrows.filter((e) => e.rail === "PROVIDER_INR");
  const totalCommittedWei = sumWei(ethEscrows.map((e) => e.totalAmount));
  const totalCommittedPaise = sumWei(inrEscrows.map((e) => e.totalAmount));
  const activeHeldWei = sumWei(activeEscrows.filter((e) => e.rail !== "PROVIDER_INR").map((e) => e.totalAmount));
  const activeHeldPaise = sumWei(activeEscrows.filter((e) => e.rail === "PROVIDER_INR").map((e) => e.totalAmount));
  const pendingReviewCount = escrows
    .flatMap((e) => e.milestones)
    .filter((m) => m.status === "SUBMITTED").length;

  const kpis: DashboardMetric[] = [
    { label: "Escrows", value: String(escrows.length), note: `${activeEscrows.length} active or awaiting acceptance` },
    { label: "Total Committed", value: sumMoney(escrows.map((e) => ({ amount: e.totalAmount, currency: e.currency }))), note: inrEscrows.length > 0 ? "Cashfree Sandbox · INR" : "Escrow totals" },
    { label: "Held in Escrow", value: sumMoney(activeEscrows.map((e) => ({ amount: e.totalAmount, currency: e.currency }))), note: "Funded & active escrows" },
    { label: "Pending Review", value: String(pendingReviewCount), note: `${disputes.length} open dispute(s)` },
  ];

  return {
    role,
    kpis,
    activeEscrows: escrows.map((e) => ({
      id: e.id,
      title: e.title,
      status: e.status,
      rail: e.rail,
      currency: e.currency,
      providerEscrowRef: e.providerEscrowRef,
      totalAmountWei: toMoneyString(e.totalAmount),
      milestoneCount: e.milestoneCount,
      completedMilestones: e.milestones.filter((m) => ["RELEASED", "SETTLED"].includes(m.status)).length,
      autoResolveEnabled: e.autoResolveEnabled,
      createdAt: e.createdAt.toISOString(),
    })),
    upcomingDeadlines: deadlines.map((d) => ({
      id: d.id,
      kind: d.kind,
      status: d.status,
      escrowId: d.escrowId,
      escrowTitle: d.escrow.title,
      milestoneTitle: d.milestone?.title ?? null,
      dueAt: d.dueAt.toISOString(),
    })),
    openDisputes: disputes.map((dp) => ({
      id: dp.id,
      escrowId: dp.escrowId,
      escrowTitle: dp.escrow.title,
      milestoneIndex: dp.milestoneIndex,
      status: dp.status,
      onChainTier: dp.onChainTier,
      frozenAmountWei: toMoneyString(dp.frozenAmount),
      currency: dp.currency,
      openedAt: dp.openedAt.toISOString(),
    })),
    recentPayments: payments.map((p) => ({
      id: p.id,
      escrowId: p.escrowId,
      escrowTitle: p.escrow.title,
      kind: p.kind,
      status: p.status,
      rail: p.rail,
      currency: p.currency,
      providerPaymentId: p.providerPaymentId,
      amountWei: toMoneyString(p.amount),
      createdAt: p.createdAt.toISOString(),
    })),
    recentNotifications: notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
    pages: DASHBOARD_CATALOG[role],
  };
}

export async function getDashboardPage(ctx: Ctx, tx: Tx, rawRole: string, page: string) {
  const role = parseRole(rawRole);
  assertRoleAccess(ctx, role);
  const meta: DashboardPageMeta | undefined = DASHBOARD_CATALOG[role].find((p) => p.page === page);
  if (!meta) {
    throw new ApiError("NOT_FOUND", `Page '${page}' does not exist in '${role}' dashboard`);
  }
  if (page === "overview") {
    return getDashboardOverview(ctx, tx, role);
  }

  const userId = requireActorUserId(ctx);
  const where = escrowScopeWhere(role, userId);

  let metrics: DashboardMetric[] = [];
  let records: DashboardRecord[] = [];

  if (page === "projects" || page === "agreements" || page === "escrow" || page === "funding") {
    const escrows = await tx.escrow.findMany({
      where,
      include: { milestones: true, participants: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const funded = escrows.filter((e) => ["FUNDED", "ACTIVE", "COMPLETED"].includes(e.status));
    const draft = escrows.filter((e) => ["DRAFT", "AWAITING_ACCEPTANCE", "AWAITING_FUNDING"].includes(e.status));
    metrics = [
      { label: "Total", value: String(escrows.length), note: `${funded.length} funded/active` },
      { label: "Pending Setup", value: String(draft.length), note: "Draft, acceptance, or funding" },
      { label: "Total Value", value: sumMoney(escrows.map((e) => ({ amount: e.totalAmount, currency: e.currency }))), note: "Sum of escrow totals" },
    ];
    records = escrows.map((e) => ({
      id: e.id,
      primary: e.title,
      secondary: `${e.milestoneCount} milestone(s) · ${e.participants.length} participant(s)`,
      status: e.status,
      amount: money(e.totalAmount, e.currency),
      detail: e.rail === "PROVIDER_INR" ? "Cashfree Sandbox · INR" : e.onChainEscrowId !== null ? `On-chain #${toMoneyString(e.onChainEscrowId)}` : "Off-chain draft",
      href: `/api/v1/escrows/${e.id}`,
    }));
  } else if (page === "clients" || page === "freelancers") {
    const targetRole = page === "clients" ? "CLIENT" : "FREELANCER";
    const participants = await tx.escrowParticipant.findMany({
      where: { role: targetRole, escrow: where },
      include: {
        user: { select: { id: true, name: true, email: true } },
        escrow: { select: { id: true, title: true, status: true, totalAmount: true, currency: true } },
      },
      orderBy: { joinedAt: "desc" },
      take: 50,
    });
    const pendingInvites = await tx.invitation.count({
      where: {
        purpose: targetRole === "CLIENT" ? "ESCROW_CLIENT" : "ESCROW_FREELANCER",
        consumedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        escrow: where,
      },
    });
    metrics = [
      { label: page === "clients" ? "Clients" : "Freelancers", value: String(participants.length), note: "Scoped escrows" },
      { label: "Pending Invites", value: String(pendingInvites), note: "Awaiting acceptance" },
    ];
    records = participants.map((p) => ({
      id: p.id,
      primary: p.user?.name ?? p.user?.email ?? p.walletAddress ?? p.id,
      secondary: p.escrow.title,
      status: p.escrow.status,
      amount: money(p.escrow.totalAmount, p.escrow.currency),
      detail: p.walletAddress ?? "Wallet pending",
      href: `/api/v1/escrows/${p.escrow.id}`,
    }));
  } else if (
    page === "milestones" ||
    page === "reviews" ||
    page === "tasks" ||
    page === "submissions" ||
    page === "revisions"
  ) {
    const milestones = await tx.milestone.findMany({
      where: { escrow: where },
      include: { escrow: { select: { id: true, title: true } } },
      orderBy: [{ createdAt: "desc" }, { index: "asc" }],
      take: 60,
    });
    const filtered =
      page === "reviews"
        ? milestones.filter((m) => m.status === "SUBMITTED")
        : page === "revisions"
          ? milestones.filter((m) => m.status === "REVISION_REQUESTED" || m.rejections > 0)
          : page === "tasks" || page === "submissions"
            ? milestones.filter((m) => ["IN_PROGRESS", "REVISION_REQUESTED", "SUBMITTED"].includes(m.status))
            : milestones;

    metrics = [
      { label: "Matching Milestones", value: String(filtered.length), note: `Out of ${milestones.length} total` },
      { label: "Submitted", value: String(milestones.filter((m) => m.status === "SUBMITTED").length), note: "Awaiting review" },
      { label: "Revisions", value: String(milestones.filter((m) => m.status === "REVISION_REQUESTED").length), note: "Action required" },
    ];
    records = filtered.map((m) => ({
      id: m.id,
      primary: m.title,
      secondary: `${m.escrow.title} · M${m.index + 1}`,
      status: m.status,
      amount: money(m.amount, m.currency),
      detail: m.currentDeadlineAt ? `Due ${m.currentDeadlineAt.toISOString()}` : "Not started",
      href: `/api/v1/milestones/${m.id}`,
    }));
  } else if (page === "payments" || page === "transactions" || page === "earnings") {
    const payments = await tx.payment.findMany({
      where: page === "earnings" ? { payeeUserId: userId } : { escrow: where },
      include: { escrow: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const settled = payments.filter((p) => p.status === "SETTLED");
    const credited = payments.filter((p) => p.status === "CREDITED");
    metrics = [
      { label: "Records", value: String(payments.length), note: `${settled.length} settled` },
      { label: "Credited (Pending Payout)", value: sumMoney(credited.map((p) => ({ amount: p.amount, currency: p.currency }))), note: "Released to you, payout in progress" },
      { label: "Settled", value: sumMoney(settled.map((p) => ({ amount: p.amount, currency: p.currency }))), note: "Paid out via Cashfree / confirmed" },
    ];
    records = payments.map((p) => ({
      id: p.id,
      primary: `${p.kind} · ${p.escrow.title}`,
      secondary: p.payeeAddress ?? p.payerAddress ?? p.rail,
      status: p.status,
      amount: money(p.amount, p.currency),
      detail: p.createdAt.toISOString(),
      href: `/api/v1/escrows/${p.escrow.id}/payments`,
    }));
  } else if (page === "disputes") {
    const disputes = await tx.dispute.findMany({
      where: { escrow: where },
      include: { escrow: { select: { title: true } } },
      orderBy: { openedAt: "desc" },
      take: 40,
    });
    metrics = [
      { label: "Total Disputes", value: String(disputes.length), note: "Across scoped escrows" },
      { label: "Open", value: String(disputes.filter((d) => !["SETTLED", "CLOSED"].includes(d.status)).length), note: "Active tiers 1–3" },
      { label: "Frozen Value", value: sumMoney(disputes.map((d) => ({ amount: d.frozenAmount, currency: d.currency }))), note: "Held pending resolution" },
    ];
    records = disputes.map((d) => ({
      id: d.id,
      primary: `${d.escrow.title} · M${d.milestoneIndex + 1}`,
      secondary: `Tier: ${d.onChainTier} · Origin: ${d.origin}`,
      status: d.status,
      amount: money(d.frozenAmount, d.currency),
      detail: d.openedAt.toISOString(),
      href: `/api/v1/disputes/${d.id}`,
    }));
  } else if (page === "documents") {
    const versions = await tx.evidenceVersion.findMany({
      where: { evidence: { escrow: where } },
      include: { evidence: { select: { title: true, escrowId: true, kind: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    metrics = [
      { label: "Evidence Versions", value: String(versions.length), note: "Participant-scoped storage" },
      { label: "Verified", value: String(versions.filter((v) => v.status === "VERIFIED").length), note: "SHA-256 + extracted" },
    ];
    records = versions.map((v) => ({
      id: v.id,
      primary: `${v.originalFilename} (v${v.version})`,
      secondary: `${v.evidence.kind} · ${v.declaredMime}`,
      status: v.status,
      amount: v.sizeBytes ? `${v.sizeBytes.toString()} B` : undefined,
      detail: v.sha256 ?? "Pending hash",
      href: `/api/v1/evidence/${v.id}`,
    }));
  } else if (page === "notifications") {
    const notes = await tx.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    metrics = [
      { label: "Notifications", value: String(notes.length), note: "Recent alerts" },
      { label: "Unread", value: String(notes.filter((n) => !n.readAt).length), note: "Requires acknowledgement" },
    ];
    records = notes.map((n) => ({
      id: n.id,
      primary: n.title,
      secondary: n.body,
      status: n.readAt ? "READ" : "UNREAD",
      detail: n.createdAt.toISOString(),
      href: `/api/v1/notifications`,
    }));
  } else if (page === "activity" || page === "reports") {
    const audits = await tx.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    metrics = [
      { label: "Audit Entries", value: String(audits.length), note: "Append-only ledger" },
    ];
    records = audits.map((a) => ({
      id: a.id,
      primary: a.action,
      secondary: `${a.entityType}:${a.entityId}`,
      status: a.toState ?? "RECORDED",
      detail: a.createdAt.toISOString(),
    }));
  } else if (page === "team" || page === "settings") {
    const [wallets, keys, webhooks] = await Promise.all([
      tx.walletLink.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
      tx.apiKey.findMany({ where: { createdById: userId, revokedAt: null }, orderBy: { createdAt: "desc" } }),
      tx.webhookEndpoint.findMany({ where: { createdById: userId }, orderBy: { createdAt: "desc" } }),
    ]);
    metrics = [
      { label: "Linked Wallets", value: String(wallets.length), note: "SIWE verified" },
      { label: "Active API Keys", value: String(keys.length), note: "Scoped credentials" },
      { label: "Webhooks", value: String(webhooks.length), note: "Registered endpoints" },
    ];
    records = [
      ...wallets.map((w) => ({
        id: w.id,
        primary: w.address,
        secondary: `Chain ${w.chainId}`,
        status: "VERIFIED",
        detail: w.verifiedAt.toISOString(),
        href: "/api/v1/wallets",
      })),
      ...keys.map((k) => ({
        id: k.id,
        primary: k.name,
        secondary: `Prefix ${k.prefix}`,
        status: "ACTIVE",
        detail: k.scopes.join(", "),
        href: "/api/v1/api-keys",
      })),
      ...webhooks.map((wh) => ({
        id: wh.id,
        primary: wh.url,
        secondary: wh.description ?? "Webhook endpoint",
        status: wh.status,
        detail: wh.eventTypes.join(", ") || "All events",
        href: "/api/v1/webhook-endpoints",
      })),
    ];
  }

  return {
    ...meta,
    metrics,
    records,
  };
}
