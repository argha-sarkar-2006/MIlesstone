import { randomBytes } from "node:crypto";
import type { PlatformRole } from "@prisma/client";
import { getAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import { sha256Hex } from "../../shared/canonical";
import { withSystem, type Ctx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { getRedis } from "../../shared/http/ratelimit";
import { addSeconds } from "../../shared/time";
import { insertAuditLog } from "../audit/repo";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type DashboardLink = {
  role: "admin" | "client" | "freelancer" | "arbiter" | "signer" | "platform_admin";
  label: string;
  frontendPath: string;
  apiOverviewPath: string;
};

export function buildDashboardsForRoles(platformRoles: PlatformRole[]): DashboardLink[] {
  const base: DashboardLink[] = [
    {
      role: "admin",
      label: "Operations Dashboard",
      frontendPath: "/admin",
      apiOverviewPath: "/api/v1/dashboard/admin/overview",
    },
    {
      role: "client",
      label: "Client Dashboard",
      frontendPath: "/client",
      apiOverviewPath: "/api/v1/dashboard/client/overview",
    },
    {
      role: "freelancer",
      label: "Freelancer Dashboard",
      frontendPath: "/freelancer",
      apiOverviewPath: "/api/v1/dashboard/freelancer/overview",
    },
  ];
  if (platformRoles.includes("ARBITER")) {
    base.push({
      role: "arbiter",
      label: "Arbiter Case Queue",
      frontendPath: "/arbiter",
      apiOverviewPath: "/api/v1/arbiter/cases",
    });
  }
  if (platformRoles.includes("SETTLEMENT_SIGNER")) {
    base.push({
      role: "signer",
      label: "Settlement Signer Queue",
      frontendPath: "/signer",
      apiOverviewPath: "/api/v1/signer/settlements",
    });
  }
  if (platformRoles.includes("SUPER_ADMIN")) {
    base.push({
      role: "platform_admin",
      label: "Platform Super Admin",
      frontendPath: "/platform-admin",
      apiOverviewPath: "/api/v1/admin/health",
    });
  }
  return base;
}

export async function issueLoginChallenge(address: Address) {
  const nonce = randomBytes(16).toString("hex");
  const ttlSec = 300;
  const expiresAt = addSeconds(new Date(), ttlSec);
  const checksummed = getAddress(address);

  await getRedis().setex(`siwe:login:${nonce}`, ttlSec, checksummed.toLowerCase());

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

  return { nonce, message, expiresAt: expiresAt.toISOString() };
}

export type SingleLoginInput =
  | { provider: "siwe"; message: string; signature: Hex }
  | { provider: "token"; email: string; token: string }
  | { provider: "demo"; email: string; name?: string };

export async function singleLogin(ctx: Ctx, input: SingleLoginInput) {
  const now = new Date();
  const expires = addSeconds(now, SESSION_TTL_SECONDS);

  if (input.provider === "demo") {
    if (process.env.DEMO_MODE !== "true" || process.env.NODE_ENV === "production") {
      throw new ApiError("FORBIDDEN", "Demo login is disabled outside DEMO_MODE");
    }
    const email = input.email.trim().toLowerCase();
    return withSystem(
      "auth.login.demo",
      async (tx) => {
        const user = await tx.user.upsert({
          where: { email },
          create: {
            email,
            name: input.name ?? email.split("@")[0],
            emailVerified: now,
          },
          update: {
            ...(input.name ? { name: input.name } : {}),
          },
          include: {
            platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
            walletLinks: true,
          },
        });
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
          metadata: { provider: "demo" },
        });
        const platformRoles = user.platformRoleGrants.map((g) => g.role);
        return {
          sessionToken,
          expiresAt: expires.toISOString(),
          user: { id: user.id, name: user.name, email: user.email },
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
          availableDashboards: buildDashboardsForRoles(platformRoles),
        };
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

        const user = await tx.user.upsert({
          where: { email },
          create: { email, name: email.split("@")[0], emailVerified: now },
          update: { emailVerified: now },
          include: {
            platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
            walletLinks: true,
          },
        });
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
          metadata: { provider: "token" },
        });
        const platformRoles = user.platformRoleGrants.map((g) => g.role);
        return {
          sessionToken,
          expiresAt: expires.toISOString(),
          user: { id: user.id, name: user.name, email: user.email },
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
          availableDashboards: buildDashboardsForRoles(platformRoles),
        };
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
  const storedAddr = await getRedis().getdel(`siwe:login:${parsed.nonce}`);
  if (!storedAddr || storedAddr !== normalizedAddr) {
    throw new ApiError("SIWE_INVALID", "SIWE challenge nonce expired, missing, or already used");
  }

  const msgHash = sha256Hex(input.message);

  return withSystem(
    "auth.login.siwe",
    async (tx) => {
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

      // Record consumed SIWE nonce so step-up routes recognize this fresh signature for 10m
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

      const platformRoles = user.platformRoleGrants.map((g) => g.role);
      return {
        sessionToken,
        expiresAt: expires.toISOString(),
        user: { id: user.id, name: user.name, email: user.email },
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
        availableDashboards: buildDashboardsForRoles(platformRoles),
      };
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
