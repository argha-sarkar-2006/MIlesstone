import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

const CASE = ethers.id("escrow-uuid-1");
const ROOT = ethers.id("merkle-root");
const MANIFEST = ethers.id("manifest");
const FROZEN = 500_000n; // ₹5,000.00 in paise

enum Status { None, Open, Ruled, PaidOut }

async function fixture() {
  const [admin, anchor, recorder, stranger] = await ethers.getSigners();
  const reg = await (await ethers.getContractFactory("CaseRegistry")).deploy(admin.address);
  await reg.grantRole(await reg.EVIDENCE_ANCHOR_ROLE(), anchor.address);
  await reg.grantRole(await reg.RECORDER_ROLE(), recorder.address);
  return { reg, admin, anchor, recorder, stranger };
}

describe("CaseRegistry (INR rail: evidence + dispute notarization)", () => {
  it("keeps an append-only evidence history per milestone", async () => {
    const { reg, anchor } = await loadFixture(fixture);
    await expect(reg.connect(anchor).anchorEvidence(CASE, 0, 1, ROOT, MANIFEST))
      .to.emit(reg, "EvidenceAnchored").withArgs(CASE, 0, 1, ROOT, MANIFEST, 0);
    const root2 = ethers.id("revision-2");
    await reg.connect(anchor).anchorEvidence(CASE, 0, 2, root2, MANIFEST);
    expect(await reg.evidenceCount(CASE, 0)).to.equal(2n);
    expect((await reg.evidenceAt(CASE, 0, 0)).merkleRoot).to.equal(ROOT);
    expect((await reg.evidenceAt(CASE, 0, 1)).attempt).to.equal(2n);
    expect(await reg.evidenceCount(CASE, 1)).to.equal(0n);
  });

  it("evidence: role-gated and rejects an empty root", async () => {
    const { reg, anchor, stranger } = await loadFixture(fixture);
    await expect(reg.connect(stranger).anchorEvidence(CASE, 0, 1, ROOT, MANIFEST)).to.be.revertedWithCustomError(reg, "AccessControlUnauthorizedAccount");
    await expect(reg.connect(anchor).anchorEvidence(CASE, 0, 1, ethers.ZeroHash, MANIFEST)).to.be.revertedWithCustomError(reg, "EmptyRoot");
  });

  it("dispute lifecycle: open → ruled (exact split) → paid out", async () => {
    const { reg, recorder } = await loadFixture(fixture);
    await expect(reg.connect(recorder).openDispute(CASE, 0, FROZEN, ethers.id("reason")))
      .to.emit(reg, "DisputeOpened").withArgs(CASE, 0, FROZEN, ethers.id("reason"));
    await expect(reg.connect(recorder).recordRuling(CASE, 0, 350_000n, 150_000n, ethers.id("ruling")))
      .to.emit(reg, "DisputeRuled").withArgs(CASE, 0, 350_000n, 150_000n, ethers.id("ruling"));
    await expect(reg.connect(recorder).recordPayout(CASE, 0, ethers.id("cf_transfer_123")))
      .to.emit(reg, "PayoutRecorded");
    const d = await reg.disputes(CASE, 0);
    expect(d.status).to.equal(Status.PaidOut);
    expect(d.freelancerPaise + d.clientPaise).to.equal(d.frozenPaise);
  });

  it("ruling must split the frozen amount exactly (no overflow trick)", async () => {
    const { reg, recorder } = await loadFixture(fixture);
    await reg.connect(recorder).openDispute(CASE, 0, FROZEN, ethers.ZeroHash);
    for (const [f, c] of [[FROZEN, 1n], [1n, 1n], [ethers.MaxUint256, 2n]] as const) {
      await expect(reg.connect(recorder).recordRuling(CASE, 0, f, c, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "AllocationMismatch");
    }
  });

  it("each step happens once and in order", async () => {
    const { reg, recorder } = await loadFixture(fixture);
    await expect(reg.connect(recorder).recordRuling(CASE, 0, 1n, FROZEN - 1n, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "WrongDisputeStatus");
    await expect(reg.connect(recorder).openDispute(CASE, 0, 0, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "ZeroAmount");
    await reg.connect(recorder).openDispute(CASE, 0, FROZEN, ethers.ZeroHash);
    await expect(reg.connect(recorder).openDispute(CASE, 0, FROZEN, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "WrongDisputeStatus");
    await expect(reg.connect(recorder).recordPayout(CASE, 0, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "WrongDisputeStatus");
    await reg.connect(recorder).recordRuling(CASE, 0, FROZEN, 0n, ethers.ZeroHash);
    await expect(reg.connect(recorder).recordRuling(CASE, 0, FROZEN, 0n, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "WrongDisputeStatus");
  });

  it("disputes: role-gated; pause blocks writes", async () => {
    const { reg, admin, recorder, anchor, stranger } = await loadFixture(fixture);
    await expect(reg.connect(stranger).openDispute(CASE, 0, FROZEN, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "AccessControlUnauthorizedAccount");
    await expect(reg.connect(anchor).openDispute(CASE, 0, FROZEN, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "AccessControlUnauthorizedAccount");
    await reg.connect(admin).pause();
    await expect(reg.connect(recorder).openDispute(CASE, 0, FROZEN, ethers.ZeroHash)).to.be.revertedWithCustomError(reg, "EnforcedPause");
  });

  it("holds no money", async () => {
    const { reg, admin } = await loadFixture(fixture);
    await expect(admin.sendTransaction({ to: await reg.getAddress(), value: 1n })).to.be.reverted;
  });
});
