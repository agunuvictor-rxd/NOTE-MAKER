import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { putObject, deleteObject } from "@/server/storage/client";
import { prisma } from "@/server/db";
import { MAX_AVATAR_SIZE_BYTES, AVATAR_SIZE } from "@/lib/config";

const ACCEPTED_AVATAR_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "heic"];
const ACCEPTED_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heic-sequence",
]);

export class AvatarUploadRejectedError extends Error {}

export function avatarStorageKey(userId: string): string {
  return `avatars/${userId}.png`;
}

export function validateAvatarFile(filename: string, buffer: Buffer): void {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (!ext || !ACCEPTED_AVATAR_EXTENSIONS.includes(ext)) {
    throw new AvatarUploadRejectedError("Unsupported file format");
  }

  if (buffer.byteLength > MAX_AVATAR_SIZE_BYTES) {
    throw new AvatarUploadRejectedError("Image must be 5MB or smaller");
  }
}

export async function validateAvatarContent(buffer: Buffer): Promise<void> {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ACCEPTED_AVATAR_MIMES.has(detected.mime)) {
    throw new AvatarUploadRejectedError(
      "File content does not match an accepted image type"
    );
  }
}

export async function processAvatar(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .rotate()
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
    .png()
    .toBuffer();
}

export async function uploadAvatar(
  userId: string,
  filename: string,
  buffer: Buffer
): Promise<void> {
  validateAvatarFile(filename, buffer);
  await validateAvatarContent(buffer);

  const processed = await processAvatar(buffer);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true },
  });

  const key = avatarStorageKey(userId);
  await putObject(key, processed);
  await prisma.user.update({
    where: { id: userId },
    data: { avatarKey: key },
  });

  if (user?.avatarKey && user.avatarKey !== key) {
    try {
      await deleteObject(user.avatarKey);
    } catch (err) {
      console.error("Failed to delete previous avatar from storage", err);
    }
  }
}

export async function removeAvatar(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { avatarKey: null },
  });

  if (user?.avatarKey) {
    try {
      await deleteObject(user.avatarKey);
    } catch (err) {
      console.error("Failed to delete avatar from storage", err);
    }
  }
}
