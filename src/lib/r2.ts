import { DeleteObjectsCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "../env.js";

export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  // R2 rejects the extra checksum headers newer AWS SDKs add to presigned uploads
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export type ImageType = keyof typeof IMAGE_TYPES;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const publicUrl = (key: string) => `${env.R2_PUBLIC_URL}/${key}`;

/** A short-lived link the admin browser can PUT one photo to */
export async function presignUpload(kind: "before" | "after", contentType: ImageType, size: number) {
  const now = new Date();
  const key = `gallery/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}-${kind}.${IMAGE_TYPES[contentType]}`;
  const uploadUrl = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: 300 } // 5 minutes
  );
  return { key, uploadUrl, publicUrl: publicUrl(key) };
}

export async function deleteObjects(keys: string[]) {
  const list = keys.filter(Boolean);
  if (!list.length) return;
  await r2.send(
    new DeleteObjectsCommand({ Bucket: env.R2_BUCKET, Delete: { Objects: list.map((Key) => ({ Key })), Quiet: true } })
  );
}