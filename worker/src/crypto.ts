import crypto from "node:crypto";

function getKey(): Buffer {
  const secret = process.env.STREAM_KEY_ENCRYPTION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("STREAM_KEY_ENCRYPTION_SECRET must be at least 16 characters");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function decryptStreamKey(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted stream key format");
  }
  const [ivHex, tagHex, encryptedHex] = parts;
  const key = getKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}
