import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const version = 1;

export function secret() {
  const value = process.env.KEY_SECRET ?? "";
  if (!/^[a-f0-9]{64}$/i.test(value))
    throw new Error("Set KEY_SECRET to 32 bytes encoded as 64 hexadecimal characters.");
  return Buffer.from(value, "hex");
}

const context = (owner: string) => Buffer.from(JSON.stringify([version, owner]));

export function seal(owner: string, value: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret(), nonce);
  cipher.setAAD(context(owner));
  return Buffer.concat([nonce, cipher.update(value, "utf8"), cipher.final(), cipher.getAuthTag()]);
}

export function unseal(owner: string, data: Buffer, storedVersion: number) {
  const key = secret();
  try {
    if (storedVersion !== version || data.length <= 28) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
    decipher.setAAD(context(owner));
    decipher.setAuthTag(data.subarray(-16));
    return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString(
      "utf8",
    );
  } catch {
    throw new Error("The saved key could not be opened. Check KEY_SECRET and the key version.");
  }
}
