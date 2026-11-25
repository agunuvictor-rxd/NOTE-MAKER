import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getOrSet, cacheKeys } from "@/server/cache";
import { CACHE_SIGNED_URL_TTL_MS } from "@/lib/config";

/**
 * Cloudflare R2 client (S3-compatible object storage).
 *
 * ADDITIVE ONLY — this module is intentionally not wired into the existing
 * upload/viewing flow (that continues to use src/server/storage/client.ts and
 * the S3_* environment variables). It exists so the app can read from/write to
 * a Cloudflare R2 bucket alongside the current storage without changing it.
 *
 * Server-only. Credentials must never reach the client bundle.
 */

interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string | null;
}

function assertR2Configured(): R2Config {
  const { R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } =
    process.env;
  if (!R2_ACCOUNT_ID || !R2_BUCKET_NAME || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in .env."
    );
  }
  return {
    accountId: R2_ACCOUNT_ID,
    bucket: R2_BUCKET_NAME,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL ?? null,
  };
}

let cachedClient: S3Client | null = null;

function getClient(config: R2Config): S3Client {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return cachedClient;
}

export async function r2PutObject(key: string, body: Buffer): Promise<void> {
  const config = assertR2Configured();
  await getClient(config).send(
    new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body })
  );
}

export async function r2GetSignedUploadUrl(
  key: string,
  contentType: string
): Promise<string> {
  const config = assertR2Configured();
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(getClient(config), command, { expiresIn: 60 * 15 });
}

export async function r2GetSignedDownloadUrl(key: string): Promise<string> {
  const config = assertR2Configured();
  return getOrSet(
    cacheKeys.signedUrl(config.bucket, key),
    CACHE_SIGNED_URL_TTL_MS,
    async () => {
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: key });
      return getSignedUrl(getClient(config), command, { expiresIn: 60 * 15 });
    }
  );
}

/**
 * Public URL for a key when a custom domain is attached to the bucket
 * (R2_PUBLIC_BASE_URL, no trailing slash). Falls back to a signed URL.
 */
export async function r2GetUrl(key: string): Promise<string> {
  const config = assertR2Configured();
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${key.replace(/^\/+/, "")}`;
  }
  return r2GetSignedDownloadUrl(key);
}

export async function r2GetImageBuffer(key: string): Promise<Buffer> {
  const config = assertR2Configured();
  const response = await getClient(config).send(
    new GetObjectCommand({ Bucket: config.bucket, Key: key })
  );

  const stream = response.Body;
  if (!stream) throw new Error("Empty response from R2");

  const chunks: Uint8Array[] = [];
  const reader = stream.transformToWebStream().getReader();
  let done = false;
  while (!done) {
    const result = await reader.read();
    done = result.done;
    if (result.value) chunks.push(result.value);
  }
  return Buffer.concat(chunks);
}

export async function r2DeleteObject(key: string): Promise<void> {
  const config = assertR2Configured();
  await getClient(config).send(
    new DeleteObjectCommand({ Bucket: config.bucket, Key: key })
  );
}