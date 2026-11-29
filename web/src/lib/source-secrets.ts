import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { MediaSourceSecrets } from "@/src/lib/media-sources";

export class MissingSourceEncryptionKeyError extends Error {
  constructor() {
    super("NMCTV_SECRETS_KEY must contain a base64-encoded 32-byte key.");
    this.name = "MissingSourceEncryptionKeyError";
  }
}

function getEncryptionKey(): Buffer {
  const encoded = process.env.NMCTV_SECRETS_KEY;
  if (!encoded) throw new MissingSourceEncryptionKeyError();

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new MissingSourceEncryptionKeyError();
  return key;
}

export function encryptMediaSourceValue(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptMediaSourceValue<T>(ciphertext: string): T {
  const [version, encodedIv, encodedTag, encodedData, extra] = ciphertext.split(":");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedData || extra) {
    throw new Error("Unsupported or malformed media source secret.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  const cleartext = Buffer.concat([
    decipher.update(Buffer.from(encodedData, "base64url")),
    decipher.final(),
  ]).toString("utf8");

  return JSON.parse(cleartext) as T;
}

export function encryptMediaSourceSecrets(secrets: MediaSourceSecrets): string {
  return encryptMediaSourceValue(secrets);
}

export function decryptMediaSourceSecrets<T extends MediaSourceSecrets>(ciphertext: string): T {
  return decryptMediaSourceValue<T>(ciphertext);
}
