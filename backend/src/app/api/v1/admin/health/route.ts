import { route } from "@/shared/http/route";
import { toMoneyString } from "@/shared/money";

export const GET = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", rateLimit: "read" },
  async ({ tx }) => {
    const [deployments, relayers, unpublishedOutbox] = await Promise.all([
      tx.contractDeployment.findMany({ include: { cursor: true } }),
      tx.relayerAccount.findMany(),
      tx.outboxEvent.count({ where: { publishedAt: null } }),
    ]);

    return {
      deployments: deployments.map((d) => ({
        id: d.id,
        chainId: d.chainId,
        address: d.address,
        acceptsNewEscrows: d.acceptsNewEscrows,
        knownIssues: d.knownIssues,
        pausedAt: d.pausedAt?.toISOString() ?? null,
        lastProcessedBlock: d.cursor?.lastProcessedBlock?.toString() ?? null,
      })),
      relayers: relayers.map((r) => ({
        role: r.role,
        address: r.address,
        nextNonce: r.nextNonce,
        lastBalanceWei: r.lastBalanceWei ? toMoneyString(r.lastBalanceWei) : null,
      })),
      unpublishedOutbox,
    };
  }
);
