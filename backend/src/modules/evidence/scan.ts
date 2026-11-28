import * as net from "node:net";
import { fileTypeFromBuffer } from "file-type";
import { unzipSync } from "fflate";

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export type ScanOutcome =
  | { status: "CLEAN"; detectedMime: string; engine: string }
  | { status: "INFECTED"; signature: string; engine: string }
  | { status: "REJECTED"; reason: string; detectedMime?: string; engine: string };

const TEXT_MIMES = new Set(["text/plain", "text/markdown", "application/json", "text/csv"]);

export async function scanClamd(buffer: Buffer, host: string, port: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let response = "";
    socket.setTimeout(25_000);
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("clamd timeout"));
    });
    socket.on("error", (err) => reject(err));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const chunkSize = 64 * 1024;
      for (let offset = 0; offset < buffer.length; offset += chunkSize) {
        const slice = buffer.subarray(offset, offset + chunkSize);
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(slice.length, 0);
        socket.write(lenBuf);
        socket.write(slice);
      }
      const zero = Buffer.alloc(4);
      zero.writeUInt32BE(0, 0);
      socket.write(zero);
    });
    socket.on("data", (d) => {
      response += d.toString("utf8");
    });
    socket.on("end", () => {
      const clean = response.replace(/\0/g, "").trim();
      if (clean.endsWith("OK")) return resolve(null);
      const match = clean.match(/stream:\s+(.+?)\s+FOUND$/);
      if (match) return resolve(match[1]);
      reject(new Error(`Unexpected clamd response: ${clean}`));
    });
  });
}

export async function scanEvidenceBuffer(params: {
  buffer: Buffer;
  declaredMime: string;
  mode: "stub" | "clamd";
  clamavHost?: string;
  clamavPort?: number;
}): Promise<ScanOutcome> {
  if (params.mode === "stub") {
    if (params.buffer.includes(EICAR_SIGNATURE)) {
      return { status: "INFECTED", signature: "EICAR-Test-Signature", engine: "stub" };
    }
  } else {
    const found = await scanClamd(
      params.buffer,
      params.clamavHost ?? "localhost",
      params.clamavPort ?? 3310
    );
    if (found) {
      return { status: "INFECTED", signature: found, engine: "clamd" };
    }
  }

  const detected = await fileTypeFromBuffer(params.buffer);
  const detectedMime = detected?.mime ?? (TEXT_MIMES.has(params.declaredMime) ? params.declaredMime : "application/octet-stream");

  if (!TEXT_MIMES.has(params.declaredMime)) {
    if (!detected || detected.mime !== params.declaredMime) {
      return {
        status: "REJECTED",
        reason: `MIME mismatch: declared ${params.declaredMime}, detected ${detected?.mime ?? "unknown"}`,
        detectedMime,
        engine: params.mode,
      };
    }
  }

  if (params.declaredMime === "application/zip") {
    try {
      const entries = unzipSync(new Uint8Array(params.buffer));
      const keys = Object.keys(entries);
      if (keys.length > 500) {
        return { status: "REJECTED", reason: "ZIP exceeds 500 entries", detectedMime, engine: params.mode };
      }
      let uncompressedTotal = 0;
      for (const k of keys) {
        if (k.toLowerCase().endsWith(".zip")) {
          return { status: "REJECTED", reason: "Nested ZIP archives are disallowed", detectedMime, engine: params.mode };
        }
        uncompressedTotal += entries[k].byteLength;
        if (uncompressedTotal > 100 * 1024 * 1024) {
          return { status: "REJECTED", reason: "ZIP uncompressed size exceeds 100 MB", detectedMime, engine: params.mode };
        }
      }
      if (params.buffer.length > 0 && uncompressedTotal / params.buffer.length > 100) {
        return { status: "REJECTED", reason: "ZIP compression ratio exceeds 100x", detectedMime, engine: params.mode };
      }
    } catch {
      return { status: "REJECTED", reason: "Corrupt ZIP archive", detectedMime, engine: params.mode };
    }
  }

  return { status: "CLEAN", detectedMime, engine: params.mode };
}
