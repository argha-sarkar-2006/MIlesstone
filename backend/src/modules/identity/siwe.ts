import { randomBytes } from "node:crypto";
import { getAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import type { Ctx, Tx } from "../../shared/db/context";
import { sha256Hex } from "../../shared/canonical";
import { ApiError } from "../../shared/http/errors";
import { addSeconds } from "../../shared/time";
import { record as auditRecord } from "../audit";

export async function issueSiweNonce(ctx: Ctx, tx: Tx, address: Address) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Only session users can link wallets");
  }
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = addSeconds(new Date(), 300);

  await tx.siweNonce.create({
    data: {
      nonce,
      userId: ctx.actor.userId,
      expiresAt,
    },
  });

  const domain = process.env.APP_DOMAIN ?? "localhost:3000";
  const uri = process.env.APP_URL ?? "http://localhost:3000";
  const chainId = Number(process.env.CHAIN_ID ?? 31337);

  const message = createSiweMessage({
    address: getAddress(address),
    chainId,
    domain,
    nonce,
    uri,
    version: "1",
    statement: "Link this wallet to your MilestoneLock account.",
  });

  return { nonce, message, expiresAt: expiresAt.toISOString() };
}

export async function verifyAndLinkWallet(
  ctx: Ctx,
  tx: Tx,
  input: { message: string; signature: Hex }
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Only session users can link wallets");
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

  const nowMs = Date.now();
  const issuedMs = parsed.issuedAt.getTime();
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

  const now = new Date();
  const updatedNonces = await tx.$queryRaw<{ id: string }[]>`
    UPDATE siwe_nonce
       SET used_at = ${now}
     WHERE nonce = ${parsed.nonce}
       AND user_id = ${ctx.actor.userId}::uuid
       AND used_at IS NULL
       AND expires_at > ${now}
    RETURNING id
  `;
  if (updatedNonces.length === 0) {
    throw new ApiError("SIWE_INVALID", "SIWE nonce expired, missing, or already used");
  }

  const addrLower = recovered.toLowerCase();
  const msgHash = sha256Hex(input.message);
  const existing = await tx.walletLink.findUnique({ where: { address: addrLower } });

  if (existing && existing.userId !== ctx.actor.userId) {
    throw new ApiError("WALLET_ALREADY_LINKED", "This wallet is already linked to another user");
  }

  const wallet = existing
    ? await tx.walletLink.update({
        where: { id: existing.id },
        data: { verifiedAt: now, siweMessageSha256: msgHash, chainId: expectedChainId },
      })
    : await tx.walletLink.create({
        data: {
          userId: ctx.actor.userId,
          address: addrLower,
          chainId: expectedChainId,
          verifiedAt: now,
          siweMessageSha256: msgHash,
        },
      });

  await auditRecord(
    tx,
    {
      actorAddress: addrLower,
      action: "identity.wallet.linked",
      entityType: "wallet_link",
      entityId: wallet.id,
      toState: "LINKED",
    },
    ctx
  );

  return {
    id: wallet.id,
    address: getAddress(wallet.address),
    chainId: wallet.chainId,
    verifiedAt: wallet.verifiedAt.toISOString(),
  };
}

export async function unlinkWallet(ctx: Ctx, tx: Tx, walletId: string) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const wallet = await tx.walletLink.findUnique({ where: { id: walletId } });
  if (!wallet || wallet.userId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Wallet link not found");
  }

  const liveParticipant = await tx.escrowParticipant.findFirst({
    where: {
      walletAddress: wallet.address,
      escrow: { status: { notIn: ["COMPLETED", "CANCELLED", "REFUNDED"] } },
    },
  });
  if (liveParticipant) {
    throw new ApiError("WALLET_IN_USE", "Wallet is bound to a non-terminal escrow");
  }

  const arbiter = await tx.arbiterProfile.findFirst({
    where: { walletAddress: wallet.address, status: "ACTIVE" },
  });
  const signer = await tx.settlementSignerProfile.findFirst({
    where: { walletAddress: wallet.address, active: true },
  });
  if (arbiter || signer) {
    throw new ApiError("WALLET_IN_USE", "Wallet is bound to an active platform role profile");
  }

  await tx.walletLink.delete({ where: { id: wallet.id } });
  await auditRecord(
    tx,
    {
      actorAddress: wallet.address,
      action: "identity.wallet.unlinked",
      entityType: "wallet_link",
      entityId: wallet.id,
      fromState: "LINKED",
    },
    ctx
  );
  return { unlinked: true };
}
