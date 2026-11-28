import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { keccak256, toBytes, type Address, type Hex } from "viem";
import { CID } from "multiformats/cid";
import * as rawCodec from "multiformats/codecs/raw";
import { sha256 as mhSha256 } from "multiformats/hashes/sha2";
import { canonicalJson } from "../../shared/canonical";

export type ManifestEvidenceItem = {
  evidenceVersionId: string;
  version: number;
  sha256: string;
  sizeBytes: number;
  mime: string;
};

export function buildEvidenceMerkleTree(items: ManifestEvidenceItem[]) {
  if (items.length === 0) {
    throw new Error("Cannot build Merkle tree from empty evidence set");
  }
  const sorted = [...items].sort((a, b) =>
    a.sha256 === b.sha256
      ? a.evidenceVersionId.localeCompare(b.evidenceVersionId)
      : a.sha256.localeCompare(b.sha256)
  );
  const values = sorted.map((item) => [
    keccak256(toBytes(item.evidenceVersionId)),
    `0x${item.sha256}` as Hex,
    item.version,
  ]);
  const tree = StandardMerkleTree.of(values, ["bytes32", "bytes32", "uint32"]);
  return {
    root: tree.root as Hex,
    sorted,
    leaves: sorted.map((item, idx) => ({
      evidenceVersionId: item.evidenceVersionId,
      sha256: item.sha256,
      leafIndex: idx,
      leafHash: tree.leafHash(values[idx]) as Hex,
    })),
  };
}

export async function buildSubmissionManifest(params: {
  chainId: number;
  contractAddress: Address;
  onChainEscrowId: string;
  milestoneIndex: number;
  submissionAttempt: number;
  criteriaHash: Hex;
  items: ManifestEvidenceItem[];
}) {
  const { root, leaves, sorted } = buildEvidenceMerkleTree(params.items);
  const manifest = {
    schema: "milestonelock.submission.v1" as const,
    chainId: params.chainId,
    contract: params.contractAddress.toLowerCase(),
    escrowId: params.onChainEscrowId,
    milestoneIndex: params.milestoneIndex,
    submissionAttempt: params.submissionAttempt,
    criteriaHash: params.criteriaHash,
    merkleRoot: root,
    items: sorted.map((it, idx) => ({
      leaf: leaves[idx].leafHash,
      sha256: it.sha256,
      size: it.sizeBytes,
      mime: it.mime,
    })),
  };

  const canonicalBytes = Buffer.from(canonicalJson(manifest), "utf8");
  const digest = await mhSha256.digest(canonicalBytes);
  const manifestCid = CID.createV1(rawCodec.code, digest).toString();
  const { createHash } = await import("node:crypto");
  const manifestSha256 = createHash("sha256").update(canonicalBytes).digest("hex");

  return {
    manifest,
    canonicalBytes,
    manifestCid,
    manifestSha256,
    merkleRoot: root,
    leaves,
  };
}
