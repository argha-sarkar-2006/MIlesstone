import { route } from "@/shared/http/route";
import { caseRegistryAddress, listCaseRecords } from "@/modules/blockchain/case-registry";

/** On-chain proof for an INR escrow: evidence anchors and dispute records on the CaseRegistry contract. */
export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ tx, params }) => ({
    contract: caseRegistryAddress(),
    records: await listCaseRecords(tx, params.id),
  })
);
