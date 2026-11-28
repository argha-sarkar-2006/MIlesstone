export async function processEvidenceJob(job: import("bullmq").Job) {
  const { createHash } = await import("node:crypto");
  const { withSystem } = await import("../../src/shared/db/context");
  const { enqueue } = await import("../../src/shared/outbox/enqueue");
  const { DedupeKeys, JOB_NAMES, QUEUES } = await import("../../src/shared/queue/names");
  const { insertAuditLog } = await import("../../src/modules/audit/repo");
  const {
    freezeEvidenceSnapshot,
    getEvidenceBuffer,
    moveEvidenceObject,
    putEvidenceJson,
    runIsolatedExtraction,
    scanEvidenceBuffer,
  } = await import("../../src/modules/evidence");

  if (job.name === JOB_NAMES.EVIDENCE_SCAN) {
    const versionId = String(job.data.versionId);
    const v = await withSystem("evidence.scan_load", (tx) =>
      tx.evidenceVersion.findUnique({ where: { id: versionId } })
    );
    if (!v || !["UPLOADED", "SCANNING"].includes(v.status)) return;

    await withSystem("evidence.scan_mark", (tx) =>
      tx.evidenceVersion.update({ where: { id: v.id }, data: { status: "SCANNING" } })
    );

    const buf = await getEvidenceBuffer(v.bucket, v.storageKey);
    const mode = process.env.MALWARE_SCAN_MODE === "clamd" ? "clamd" : "stub";
    const outcome = await scanEvidenceBuffer({
      buffer: buf,
      declaredMime: v.declaredMime,
      mode,
      clamavHost: process.env.CLAMAV_HOST,
      clamavPort: Number(process.env.CLAMAV_PORT ?? 3310),
    });

    await withSystem("evidence.scan_save", async (tx) => {
      if (outcome.status === "CLEAN") {
        const cleanKey = v.storageKey.replace(/^quarantine\//, "clean/");
        await moveEvidenceObject(v.bucket, v.storageKey, cleanKey);
        await tx.evidenceVersion.update({
          where: { id: v.id },
          data: {
            status: "CLEAN",
            storageKey: cleanKey,
            detectedMime: outcome.detectedMime,
            scanEngine: outcome.engine,
            scannedAt: new Date(),
          },
        });
        await enqueue(
          tx,
          {
            aggregateType: "evidence_version",
            aggregateId: v.id,
            eventType: "evidence.clean",
            queue: QUEUES.EVIDENCE,
            jobName: JOB_NAMES.EVIDENCE_HASH,
            dedupeKey: DedupeKeys.evidenceHash(v.id),
            payload: { versionId: v.id },
          },
          { requestId: `ev_${v.id}`, actorType: "SYSTEM", actorId: "SYSTEM:evidence.scan" }
        );
      } else {
        const infectedKey = v.storageKey.replace(/^quarantine\//, "infected/");
        await moveEvidenceObject(v.bucket, v.storageKey, infectedKey);
        await tx.evidenceVersion.update({
          where: { id: v.id },
          data: {
            status: outcome.status === "INFECTED" ? "INFECTED" : "REJECTED",
            storageKey: infectedKey,
            scanEngine: outcome.engine,
            scanSignature: outcome.status === "INFECTED" ? outcome.signature : outcome.reason,
            suspicious: true,
            scannedAt: new Date(),
          },
        });
        await insertAuditLog(tx, {
          actorType: "SYSTEM",
          actorId: "SYSTEM:evidence.scan",
          action: "evidence.rejected",
          entityType: "evidence_version",
          entityId: v.id,
          toState: outcome.status,
          reason: outcome.status === "INFECTED" ? outcome.signature : outcome.reason,
        });
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.EVIDENCE_HASH) {
    const versionId = String(job.data.versionId);
    const v = await withSystem("evidence.hash_load", (tx) =>
      tx.evidenceVersion.findUnique({ where: { id: versionId } })
    );
    if (!v || v.status !== "CLEAN") return;
    const buf = await getEvidenceBuffer(v.bucket, v.storageKey);
    const digest = createHash("sha256").update(buf).digest("hex");

    await withSystem("evidence.hash_save", async (tx) => {
      if (v.sha256 && v.sha256 !== digest) {
        await tx.evidenceVersion.update({
          where: { id: v.id },
          data: { status: "REJECTED", scanSignature: "sha256_mismatch", suspicious: true },
        });
        return;
      }
      await tx.evidenceVersion.update({
        where: { id: v.id },
        data: { sha256: digest },
      });
      await enqueue(
        tx,
        {
          aggregateType: "evidence_version",
          aggregateId: v.id,
          eventType: "evidence.hashed",
          queue: QUEUES.EVIDENCE,
          jobName: JOB_NAMES.EVIDENCE_EXTRACT,
          dedupeKey: DedupeKeys.evidenceExtract(v.id),
          payload: { versionId: v.id },
        },
        { requestId: `ev_${v.id}`, actorType: "SYSTEM", actorId: "SYSTEM:evidence.hash" }
      );
    });
    return;
  }

  if (job.name === JOB_NAMES.EVIDENCE_EXTRACT) {
    const versionId = String(job.data.versionId);
    const v = await withSystem("evidence.extract_load", (tx) =>
      tx.evidenceVersion.findUnique({ where: { id: versionId } })
    );
    if (!v || v.status !== "CLEAN") return;
    const buf = await getEvidenceBuffer(v.bucket, v.storageKey);
    const extracted = await runIsolatedExtraction(buf, v.detectedMime ?? v.declaredMime);
    const extractedKey = `extracted/${v.id}.json`;
    await putEvidenceJson(v.bucket, extractedKey, extracted);

    await withSystem("evidence.extract_save", async (tx) => {
      await tx.evidenceVersion.update({
        where: { id: v.id },
        data: {
          status: "VERIFIED",
          extractedKey,
          suspicious: v.suspicious || extracted.injectionHits.length > 0,
        },
      });
    });
    return;
  }

  if (job.name === JOB_NAMES.EVIDENCE_SNAPSHOT) {
    await withSystem("evidence.snapshot", (tx) =>
      freezeEvidenceSnapshot(tx, {
        milestoneId: String(job.data.milestoneId),
        disputeId: job.data.disputeId ? String(job.data.disputeId) : null,
        purpose: job.data.purpose === "ARBITRATION" ? "ARBITRATION" : "AUTO_RELEASE_CHECK",
        actorType: "SYSTEM",
        actorId: "SYSTEM:evidence.snapshot",
      })
    );
  }
}
