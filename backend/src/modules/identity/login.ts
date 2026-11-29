import { randomBytes, randomInt } from "node:crypto";
import type { AccountRole, PlatformRole } from "@prisma/client";
import nodemailer from "nodemailer";
import { getAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import { sha256Hex } from "../../shared/canonical";
import { withSystem, type Ctx, type Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { logger } from "../../shared/logger";
import { addSeconds } from "../../shared/time";
import { insertAuditLog } from "../audit/repo";
import { hashPassword, verifyPassword } from "./password";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type DashboardLink = {
  role: "admin" | "client" | "freelancer" | "arbiter" | "signer" | "platform_admin";
  label: string;
  frontendPath: string;
  apiOverviewPath: string;
};

export function buildDashboardsForRoles(
  platformRoles: PlatformRole[],
  accountRole: AccountRole = "CLIENT"
): DashboardLink[] {
  const list: DashboardLink[] = [];
  const isAdmin = accountRole === "ADMIN" || platformRoles.includes("SUPER_ADMIN");

  if (isAdmin) {
    list.push({
      role: "admin",
      label: "Operations Dashboard",
      frontendPath: "/admin",
      apiOverviewPath: "/api/v1/dashboard/admin/overview",
    });
  } else if (accountRole === "FREELANCER") {
    list.push({
      role: "freelancer",
      label: "Freelancer Dashboard",
      frontendPath: "/freelancer",
      apiOverviewPath: "/api/v1/dashboard/freelancer/overview",
    });
  } else {
    list.push({
      role: "client",
      label: "Client Dashboard",
      frontendPath: "/client",
      apiOverviewPath: "/api/v1/dashboard/client/overview",
    });
  }

  if (platformRoles.includes("ARBITER")) {
    list.push({
      role: "arbiter",
      label: "Arbiter Case Queue",
      frontendPath: "/arbiter",
      apiOverviewPath: "/api/v1/arbiter/cases",
    });
  }
  if (platformRoles.includes("SETTLEMENT_SIGNER")) {
    list.push({
      role: "signer",
      label: "Settlement Signer Queue",
      frontendPath: "/signer",
      apiOverviewPath: "/api/v1/signer/settlements",
    });
  }
  if (platformRoles.includes("SUPER_ADMIN")) {
    list.push({
      role: "platform_admin",
      label: "Platform Super Admin",
      frontendPath: "/platform-admin",
      apiOverviewPath: "/api/v1/admin/health",
    });
  }
  return list;
}

export type ChallengeInput =
  | { provider: "siwe"; address: Address }
  | { provider: "email"; email: string };

export async function issueLoginChallenge(input: ChallengeInput | Address) {
  const req: ChallengeInput =
    typeof input === "string" ? { provider: "siwe", address: input } : input;

  if (req.provider === "email") {
    const email = req.email.trim().toLowerCase();
    const rawCode = String(randomInt(100000, 1000000));
    const secret = process.env.AUTH_SECRET ?? "";
    const tokenHash = sha256Hex(`${rawCode}${secret}`);
    const expiresAt = addSeconds(new Date(), 15 * 60);

    await withSystem("auth.challenge.email", async (tx) => {
      await tx.verificationToken.deleteMany({ where: { identifier: email } });
      await tx.verificationToken.create({
        data: {
          identifier: email,
          token: tokenHash,
          expires: expiresAt,
        },
      });
    });

    if (process.env.NOTIFICATION_EMAIL_ENABLED === "true" && process.env.EMAIL_SERVER) {
      const transport = nodemailer.createTransport(process.env.EMAIL_SERVER);
      await transport.sendMail({
        from: process.env.EMAIL_FROM ?? "noreply@milestonelock.local",
        to: email,
        subject: "Your MilestoneLock login code",
        text: `Your one-time MilestoneLock login code is: ${rawCode} (expires in 15 minutes).`,
      });
    } else {
      logger.info({ email, code: rawCode }, "auth.challenge.email issued (SMTP disabled)");
    }

    const exposeDevToken =
      process.env.NODE_ENV !== "production" && process.env.DEMO_MODE === "true";

    return {
      provider: "email" as const,
      sent: true,
      expiresAt: expiresAt.toISOString(),
      ...(exposeDevToken ? { devToken: rawCode } : {}),
    };
  }

  const nonce = randomBytes(16).toString("hex");
  const ttlSec = 300;
  const expiresAt = addSeconds(new Date(), ttlSec);
  const checksummed = getAddress(req.address);

  await withSystem("auth.challenge.siwe", async (tx) => {
    await tx.verificationToken.create({
      data: {
        identifier: `siwe:login:${nonce}`,
        token: checksummed.toLowerCase(),
        expires: expiresAt,
      },
    });
  });

  const domain = process.env.APP_DOMAIN ?? "localhost:3000";
  const uri = process.env.APP_URL ?? "http://localhost:3000";
  const chainId = Number(process.env.CHAIN_ID ?? 31337);

  const message = createSiweMessage({
    address: checksummed,
    chainId,
    domain,
    nonce,
    uri,
    version: "1",
    statement: "Sign in to MilestoneLock.",
  });

  return { provider: "siwe" as const, nonce, message, expiresAt: expiresAt.toISOString() };
}

function formatSessionResponse(
  sessionToken: string,
  expires: Date,
  user: {
    id: string;
    name: string | null;
    email: string | null;
    accountRole: AccountRole;
    platformRoleGrants: { id: string; role: PlatformRole; walletAddress: string | null }[];
    walletLinks: { id: string; address: string; chainId: number; verifiedAt: Date }[];
  }
) {
  const platformRoles = user.platformRoleGrants.map((g) => g.role);
  return {
    sessionToken,
    expiresAt: expires.toISOString(),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.accountRole,
    },
    platformRoles: user.platformRoleGrants.map((g) => ({
      id: g.id,
      role: g.role,
      walletAddress: g.walletAddress ? getAddress(g.walletAddress) : null,
    })),
    wallets: user.walletLinks.map((w) => ({
      id: w.id,
      address: getAddress(w.address),
      chainId: w.chainId,
      verifiedAt: w.verifiedAt.toISOString(),
    })),
    availableDashboards: buildDashboardsForRoles(platformRoles, user.accountRole),
  };
}

export async function registerUser(
  ctx: Ctx,
  input: { name: string; email: string; password: string; role: "CLIENT" | "FREELANCER" }
) {
  const now = new Date();
  const expires = addSeconds(now, SESSION_TTL_SECONDS);
  const email = input.email.trim().toLowerCase();
  const passwordHash = hashPassword(input.password);

  return withSystem(
    "auth.register",
    async (tx) => {
      const existing = await tx.user.findUnique({ where: { email } });
      if (existing) {
        throw new ApiError("INVALID_STATE", "An account with this email already exists");
      }

      const user = await tx.user.create({
        data: {
          email,
          name: input.name.trim(),
          passwordHash,
          accountRole: input.role,
        },
        include: {
          platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
          walletLinks: true,
        },
      });

      const sessionToken = randomBytes(32).toString("hex");
      await tx.session.create({
        data: { sessionToken, userId: user.id, expires },
      });

      await insertAuditLog(tx, {
        requestId: ctx.requestId,
        actorType: "USER",
        actorId: user.id,
        action: "auth.register",
        entityType: "user",
        entityId: user.id,
        metadata: { role: input.role },
      });

      return formatSessionResponse(sessionToken, expires, user);
    },
    { requestId: ctx.requestId }
  );
}

/**
 * Provision an invite-only CLIENT user account if one does not already exist.
 * Returns the generated temporary password only when a new account is created.
 */
export async function provisionInvitedClient(
  tx: Tx,
  input: { email: string; name?: string | null }
): Promise<{ userId: string; email: string; provisioned: boolean; tempPassword: string | null }> {
  const email = input.email.trim().toLowerCase();
  const existing = await tx.user.findUnique({ where: { email } });
  if (existing) {
    return { userId: existing.id, email, provisioned: false, tempPassword: null };
  }
  const tempPassword = `ML-${randomBytes(6).toString("base64url")}`;
  const passwordHash = hashPassword(tempPassword);
  const user = await tx.user.create({
    data: {
      email,
      name: input.name?.trim() || email.split("@")[0],
      passwordHash,
      accountRole: "CLIENT",
    },
  });
  return { userId: user.id, email, provisioned: true, tempPassword };
}

export type SingleLoginInput =
  | { provider: "password"; email: string; password: string }
  | { provider: "siwe"; message: string; signature: Hex; role?: "CLIENT" | "FREELANCER" }
  | { provider: "token"; email: string; token: string };

export async function singleLogin(ctx: Ctx, input: SingleLoginInput) {
  const now = new Date();
  const expires = addSeconds(now, SESSION_TTL_SECONDS);

  if (input.provider === "password") {
    const email = input.email.trim().toLowerCase();
    return withSystem(
      "auth.login.password",
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { email },
          include: {
            platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
            walletLinks: true,
          },
        });
        if (!user || !verifyPassword(input.password, user.passwordHash)) {
          throw new ApiError("AUTH_REQUIRED", "Invalid email or password");
        }
        if (user.disabledAt) {
          throw new ApiError("FORBIDDEN", "Account is disabled");
        }
        const sessionToken = randomBytes(32).toString("hex");
        await tx.session.create({
          data: { sessionToken, userId: user.id, expires },
        });
        await insertAuditLog(tx, {
          requestId: ctx.requestId,
          actorType: "USER",
          actorId: user.id,
          action: "auth.login",
          entityType: "user",
          entityId: user.id,
          metadata: { provider: "password", role: user.accountRole },
        });
        return formatSessionResponse(sessionToken, expires, user);
      },
      { requestId: ctx.requestId }
    );
  }

  if (input.provider === "token") {
    const email = input.email.trim().toLowerCase();
    const secret = process.env.AUTH_SECRET ?? "";
    const hashed = sha256Hex(`${input.token}${secret}`);
    const plainHash = sha256Hex(input.token);

    return withSystem(
      "auth.login.token",
      async (tx) => {
        const consumed = await tx.verificationToken.findFirst({
          where: {
            identifier: email,
            token: { in: [hashed, plainHash, input.token] },
            expires: { gt: now },
          },
        });
        if (!consumed) {
          throw new ApiError("AUTH_REQUIRED", "Invalid or expired verification token");
        }
        await tx.verificationToken.delete({
          where: { identifier_token: { identifier: consumed.identifier, token: consumed.token } },
        });

        const existingUser = await tx.user.findUnique({ where: { email } });
        if (!existingUser) {
          throw new ApiError("AUTH_REQUIRED", "No account registered for this email; register first");
        }
        if (existingUser.disabledAt) {
          throw new ApiError("FORBIDDEN", "Account is disabled");
        }

        const user = await tx.user.update({
          where: { id: existingUser.id },
          data: { emailVerified: now },
          include: {
            platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
            walletLinks: true,
          },
        });

        const sessionToken = randomBytes(32).toString("hex");
        await tx.session.create({
          data: { sessionToken, userId: user.id, expires },
        });
        await insertAuditLog(tx, {
          requestId: ctx.requestId,
          actorType: "USER",
          actorId: user.id,
          action: "auth.login",
          entityType: "user",
          entityId: user.id,
          metadata: { provider: "token" },
        });
        return formatSessionResponse(sessionToken, expires, user);
      },
      { requestId: ctx.requestId }
    );
  }

  let parsed: ReturnType<typeof parseSiweMessage>;
  try {
    parsed = parseSiweMessage(input.message);
  } catch {
    throw new ApiError("SIWE_INVALID", "Malformed SIWE message");
  }

  const expectedDomain = process.env.APP_DOMAIN ?? "localhost:3000";
  const expectedUri = process.env.APP_URL ?? "http://localhost:3000";
  const expectedChainId = Number(process.env.CHAIN_ID ?? 31337);

  if (
    parsed.domain !== expectedDomain ||
    !parsed.uri?.startsWith(expectedUri) ||
    parsed.chainId !== expectedChainId ||
    !parsed.address ||
    !parsed.nonce ||
    !parsed.issuedAt
  ) {
    throw new ApiError("SIWE_INVALID", "SIWE domain, URI, chainId, issuedAt, or nonce invalid");
  }

  const issuedMs = parsed.issuedAt.getTime();
  const nowMs = now.getTime();
  if (nowMs - issuedMs > 5 * 60_000 || issuedMs > nowMs + 60_000) {
    throw new ApiError("SIWE_INVALID", "SIWE message issuedAt is outside allowed window");
  }

  const recovered = await recoverMessageAddress({
    message: input.message,
    signature: input.signature,
  }).catch(() => null);

  if (!recovered || getAddress(recovered) !== getAddress(parsed.address)) {
    throw new ApiError("SIWE_INVALID", "EOA signature verification failed");
  }

  const normalizedAddr = getAddress(parsed.address).toLowerCase();
  const msgHash = sha256Hex(input.message);

  return withSystem(
    "auth.login.siwe",
    async (tx) => {
      const challengeRow = await tx.verificationToken.findFirst({
        where: {
          identifier: `siwe:login:${parsed.nonce}`,
          token: normalizedAddr,
          expires: { gt: now },
        },
      });
      if (!challengeRow) {
        throw new ApiError("SIWE_INVALID", "SIWE challenge nonce expired, missing, or already used");
      }
      await tx.verificationToken.delete({
        where: { identifier_token: { identifier: challengeRow.identifier, token: challengeRow.token } },
      });

      let existingLink = await tx.walletLink.findUnique({
        where: { address: normalizedAddr },
        include: {
          user: {
            include: {
              platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
              walletLinks: true,
            },
          },
        },
      });

      if (!existingLink) {
        const createdUser = await tx.user.create({
          data: {
            name: `${normalizedAddr.slice(0, 6)}...${normalizedAddr.slice(-4)}`,
            accountRole: input.role ?? "CLIENT",
            walletLinks: {
              create: {
                address: normalizedAddr,
                chainId: expectedChainId,
                verifiedAt: now,
                siweMessageSha256: msgHash,
              },
            },
          },
          include: {
            platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
            walletLinks: true,
          },
        });
        existingLink = {
          ...createdUser.walletLinks[0],
          user: createdUser,
        };
      } else {
        await tx.walletLink.update({
          where: { id: existingLink.id },
          data: { verifiedAt: now, siweMessageSha256: msgHash },
        });
      }

      const user = existingLink.user;
      if (user.disabledAt) {
        throw new ApiError("FORBIDDEN", "Account is disabled");
      }

      await tx.siweNonce.create({
        data: {
          nonce: parsed.nonce!,
          userId: user.id,
          expiresAt: addSeconds(now, 300),
          usedAt: now,
        },
      });

      const sessionToken = randomBytes(32).toString("hex");
      await tx.session.create({
        data: { sessionToken, userId: user.id, expires },
      });
      await insertAuditLog(tx, {
        requestId: ctx.requestId,
        actorType: "USER",
        actorId: user.id,
        action: "auth.login",
        entityType: "user",
        entityId: user.id,
        metadata: { provider: "siwe", address: normalizedAddr },
      });

      return formatSessionResponse(sessionToken, expires, user);
    },
    { requestId: ctx.requestId }
  );
}

export async function logoutSession(ctx: Ctx, sessionToken: string | undefined) {
  if (!sessionToken) {
    return { loggedOut: true };
  }
  await withSystem(
    "auth.logout",
    async (tx) => {
      await tx.session.deleteMany({ where: { sessionToken } });
      if (ctx.actor.type === "USER") {
        await insertAuditLog(tx, {
          requestId: ctx.requestId,
          actorType: "USER",
          actorId: ctx.actor.userId,
          action: "auth.logout",
          entityType: "user",
          entityId: ctx.actor.userId,
        });
      }
    },
    { requestId: ctx.requestId }
  );
  return { loggedOut: true };
}
