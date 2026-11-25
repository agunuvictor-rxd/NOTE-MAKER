import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getOrSet, cacheKeys } from "@/server/cache";
import { CACHE_SIGNED_URL_TTL_MS } from "@/lib/config";

function assertStorageConfigured(): void {
  const { S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT, S3_BUCKET } =
    process.env;
  if (!S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error(
      "Object storage is not configured. Set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (and S3_ENDPOINT for local MinIO) in .env."
    );
  }
  if (!S3_ENDPOINT) {
    throw new Error(
      "Object storage endpoint is missing. Set S3_ENDPOINT (e.g. http://localhost:9000 for local MinIO)."
    );
  }
  if (!S3_BUCKET) {
    throw new Error("Object storage bucket is missing. Set S3_BUCKET in .env.");
  }
}

const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  },
});

const BUCKET = process.env.S3_BUCKET ?? "notescan-uploads";

export async function putObject(key: string, body: Buffer): Promise<void> {
  assertStorageConfigured();
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
    })
  );
}

export async function getSignedUploadUrl(
  key: string,
  contentType: string
): Promise<string> {
  assertStorageConfigured();
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3, command, { expiresIn: 60 * 15 });
}

export async function getSignedDownloadUrl(key: string): Promise<string> {
  assertStorageConfigured();
  return getOrSet(
    cacheKeys.signedUrl(BUCKET, key),
    CACHE_SIGNED_URL_TTL_MS,
    async () => {
      const command = new GetObjectCommand({
        Bucket: BUCKET,
        Key: key,
      });
      return getSignedUrl(s3, command, { expiresIn: 60 * 15 });
    }
  );
}

export async function getImageBuffer(key: string): Promise<Buffer> {
  assertStorageConfigured();
  const response = await s3.send(
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );

  const stream = response.Body;
  if (!stream) throw new Error("Empty response from S3");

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

export async function deleteObject(key: string): Promise<void> {
  assertStorageConfigured();
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );
}
