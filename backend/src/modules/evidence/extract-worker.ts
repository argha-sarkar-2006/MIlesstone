import { createHash } from "node:crypto";
import { unzipSync } from "fflate";

const INJECTION_PATTERNS = [
  /ignore\s+(all|previous|prior)\s+instructions/i,
  /system\s+prompt/i,
  /auto_resolution_eligible/i,
  /you\s+are\s+now/i,
  /verdict:\s*PASS/i,
];

export function detectInjectionSignals(text: string): string[] {
  const hits: string[] = [];
  for (const rx of INJECTION_PATTERNS) {
    const m = text.match(rx);
    if (m) hits.push(m[0]);
  }
  return hits;
}

export function extractEvidencePayload(buffer: Buffer, mime: string): {
  extractedText: string;
  truncated: boolean;
  files?: { name: string; size: number }[];
  injectionHits: string[];
} {
  const MAX_CHARS = 200_000;
  let combined = "";
  let files: { name: string; size: number }[] | undefined;

  if (mime === "application/zip") {
    const entries = unzipSync(new Uint8Array(buffer));
    files = Object.entries(entries).map(([name, data]) => ({ name, size: data.byteLength }));
    const parts: string[] = [`ZIP listing (${files.length} entries):\n`];
    for (const [name, data] of Object.entries(entries)) {
      parts.push(`- ${name} (${data.byteLength} bytes)\n`);
      if (
        data.byteLength <= 200 * 1024 &&
        /\.(txt|md|json|csv|ts|tsx|js|jsx|sol|py|yml|yaml)$/i.test(name)
      ) {
        const text = Buffer.from(data)
          .toString("utf8")
          .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
        parts.push(`\n--- ${name} ---\n${text}\n`);
      }
    }
    combined = parts.join("");
  } else if (
    mime.startsWith("text/") ||
    mime === "application/json"
  ) {
    combined = buffer
      .toString("utf8")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  } else {
    combined = `[binary ${mime}, ${buffer.byteLength} bytes, sha256=${createHash("sha256").update(buffer).digest("hex")}]`;
  }

  const truncated = combined.length > MAX_CHARS;
  const extractedText = truncated ? combined.slice(0, MAX_CHARS) : combined;
  const injectionHits = detectInjectionSignals(extractedText);

  return { extractedText, truncated, files, injectionHits };
}

if (process.send && process.env.EVIDENCE_EXTRACT_WORKER === "1") {
  process.on("message", (msg: { bufferBase64: string; mime: string }) => {
    try {
      const buf = Buffer.from(msg.bufferBase64, "base64");
      const out = extractEvidencePayload(buf, msg.mime);
      process.send!({ ok: true, result: out });
    } catch (err) {
      process.send!({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}
