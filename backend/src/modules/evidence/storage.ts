import { S3Client, GetObjectCommand, HeadObjectCommand, CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";

let cachedS3: S3Client | null = null;

export function getS3Client(): S3Client {
  if (cachedS3) return cachedS3;
  const endpoint = process.env.S3_ENDPOINT ?? "http://localhost:9000";
  const region = process.env.S3_REGION ?? "us-east-1";
  const accessKeyId =
    process.env.S3_ACCESS_KEY_ID ?? process.env.S3_READONLY_ACCESS_KEY_ID ?? "minio";
  const secretAccessKey =
    process.env.S3_SECRET_ACCESS_KEY ?? process.env.S3_READONLY_SECRET_ACCESS_KEY ?? "minio12345";

  cachedS3 = new S3Client({
    endpoint,
    region,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId, secretAccessKey },
  });
  return cachedS3;
}

export function getEvidenceBucket(): string {
  return process.env.S3_BUCKET ?? "ml-evidence-local";
}

export async function createEvidencePresignedPost(params: {
  key: string;
  mime: string;
  maxBytes: number;
  expiresSec?: number;
}) {
  const bucket = getEvidenceBucket();
  const { url, fields } = await createPresignedPost(getS3Client(), {
    Bucket: bucket,
    Key: params.key,
    Conditions: [
      ["content-length-range", 1, params.maxBytes],
      ["eq", "$Content-Type", params.mime],
    ],
    Fields: { "Content-Type": params.mime },
    Expires: params.expiresSec ?? 600,
  });
  return { bucket, url, fields };
}

export async function headEvidenceObject(bucket: string, key: string) {
  return getS3Client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getEvidenceBuffer(bucket: string, key: string): Promise<Buffer> {
  const res = await getS3Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const body = res.Body;
  if (!body) throw new Error(`Empty S3 body for ${key}`);
  if (body instanceof Readable) {
    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  const bytes = await body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function putEvidenceJson(bucket: string, key: string, value: unknown): Promise<void> {
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: JSON.stringify(value),
      ContentType: "application/json; charset=utf-8",
    })
  );
}

export async function moveEvidenceObject(bucket: string, fromKey: string, toKey: string): Promise<void> {
  const s3 = getS3Client();
  await s3.send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${fromKey}`,
      Key: toKey,
    })
  );
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: fromKey }));
}

export async function createEvidenceDownloadUrl(params: {
  bucket: string;
  key: string;
  filename: string;
  mime: string;
  expiresSec?: number;
}): Promise<string> {
  const isInlineSafe =
    params.mime === "application/pdf" ||
    params.mime.startsWith("image/");
  const cmd = new GetObjectCommand({
    Bucket: params.bucket,
    Key: params.key,
    ResponseContentDisposition: `attachment; filename="${params.filename.replace(/"/g, "")}"`,
    ResponseContentType: isInlineSafe ? params.mime : "application/octet-stream",
  });
  return getSignedUrl(getS3Client(), cmd, { expiresIn: params.expiresSec ?? 300 });
}
