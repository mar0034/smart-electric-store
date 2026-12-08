import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

export function decodeEncryptionKey(encoded) {
  if (typeof encoded !== "string") throw new Error("Order encryption is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) throw new Error("Order encryption key must be 32 random bytes encoded as base64.");
  return key;
}

export function encryptCustomer(customer, key) {
  return encryptJson(customer, key);
}

export function encryptJson(value, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { version: 1, iv: iv.toString("base64url"), ciphertext: ciphertext.toString("base64url"), tag: cipher.getAuthTag().toString("base64url") };
}

export function decryptCustomer(envelope, key) {
  const value = decryptJson(envelope, key);
  if (!value || typeof value.name !== "string" || typeof value.phone !== "string" || typeof value.address !== "string") {
    throw new Error("Decrypted customer data has an invalid format.");
  }
  return value;
}

export function decryptJson(envelope, key) {
  if (!envelope || envelope.version !== 1 || typeof envelope.iv !== "string" ||
      typeof envelope.ciphertext !== "string" || typeof envelope.tag !== "string") {
    throw new Error("Encrypted customer data has an invalid format.");
  }
  const iv = Buffer.from(envelope.iv, "base64url");
  const tag = Buffer.from(envelope.tag, "base64url");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length > 8192) throw new Error("Encrypted customer data has an invalid size.");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  const value = JSON.parse(plaintext);
  return value;
}

export function keyedDigest(secret, value, namespace) {
  return createHmac("sha256", secret).update(`${namespace}:${value}`).digest("hex");
}
