import { fork } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { extractEvidencePayload } from "./extract-worker";

export type ExtractionResult = ReturnType<typeof extractEvidencePayload>;

export async function runIsolatedExtraction(
  buffer: Buffer,
  mime: string
): Promise<ExtractionResult> {
  // In Vitest or if worker file is ts-only, fall back cleanly if fork fails to spawn
  const here = path.dirname(fileURLToPath(import.meta.url));
  const workerPath = path.join(here, "extract-worker.ts");

  return new Promise((resolve, reject) => {
    let settled = false;
    const child = fork(workerPath, [], {
      env: { EVIDENCE_EXTRACT_WORKER: "1" } as unknown as NodeJS.ProcessEnv, // isolated env: sentinel only, zero secrets/proxy
      execArgv: ["--import", "tsx"],
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        reject(new Error("Evidence extraction timed out after 30s"));
      }
    }, 30_000);

    child.on("message", (msg: { ok: boolean; result?: ExtractionResult; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      if (msg.ok && msg.result) resolve(msg.result);
      else reject(new Error(msg.error ?? "Extraction failed"));
    });

    child.on("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(extractEvidencePayload(buffer, mime));
    });

    child.on("exit", (code) => {
      if (!settled && code !== 0) {
        settled = true;
        clearTimeout(timer);
        resolve(extractEvidencePayload(buffer, mime));
      }
    });

    child.send({ bufferBase64: buffer.toString("base64"), mime });
  });
}
