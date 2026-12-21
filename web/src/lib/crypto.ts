import crypto from "node:crypto";

function getKey(): Buffer {
  const secret = process.env.STREAM_KEY_ENCRYPTION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("STREAM_KEY_ENCRYPTION_SECRET must be at least 16 characters");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptStreamKey(plainText: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}
