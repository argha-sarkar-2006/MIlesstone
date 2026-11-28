import type { ContractDeployment } from "@prisma/client";
import type { Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";

export const DR1_ISSUE = "RESOLVE_DISPUTE_ALWAYS_REVERTS";

export function isDr1Deployment(dep: Pick<ContractDeployment, "knownIssues">): boolean {
  return dep.knownIssues.includes(DR1_ISSUE);
}

export async function getDefaultDeployment(tx: Tx): Promise<ContractDeployment> {
  const preferred = process.env.ESCROW_CONTRACT_ADDRESS?.toLowerCase();
  if (preferred) {
    const exact = await tx.contractDeployment.findFirst({
      where: { address: preferred, acceptsNewEscrows: true },
    });
    if (exact) return exact;
  }
  const fallback = await tx.contractDeployment.findFirst({
    where: { acceptsNewEscrows: true },
    orderBy: { createdAt: "desc" },
  });
  if (!fallback) {
    throw new ApiError("FEATURE_DISABLED", "No active contract deployment configured");
  }
  return fallback;
}

export async function getDeploymentOrThrow(tx: Tx, deploymentId: string): Promise<ContractDeployment> {
  const dep = await tx.contractDeployment.findUnique({ where: { id: deploymentId } });
  if (!dep) {
    throw new ApiError("NOT_FOUND", "Contract deployment not found");
  }
  return dep;
}

export async function listAllDeployments(tx: Tx): Promise<ContractDeployment[]> {
  return tx.contractDeployment.findMany({ orderBy: { createdAt: "asc" } });
}
