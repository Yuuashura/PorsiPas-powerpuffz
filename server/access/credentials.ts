import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { emailProblem, newPasswordProblem, usernameProblem } from "../../shared/field-rules";

const unknownAccountHash = `porsipas-login:${"00".repeat(64)}`;

export type Credentials = { email: string; password: string };

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export function normalizeAccountEmail(value: unknown) {
  return typeof value === "string" && !emailProblem(value) ? value.trim().toLowerCase() : null;
}

export function normalizeUsername(value: unknown) {
  return typeof value === "string" && !usernameProblem(value) ? value.trim().toLowerCase() : null;
}

export function isNewPassword(value: unknown): value is string {
  return !newPasswordProblem(value);
}

/** Returns credentials that can be stored, or the reason they are refused. */
export function parseNewCredentials({ email, password }: { email?: unknown; password?: unknown }): Credentials | string {
  const address = normalizeAccountEmail(email);
  if (!address) return emailProblem(email);
  return isNewPassword(password) ? { email: address, password } : newPasswordProblem(password);
}

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await deriveKey(password, salt)).toString("hex")}`;
}

// Derive a key for unknown accounts too, so response time does not reveal which accounts exist.
export async function verifyPassword(password: string, storedHash: string | undefined) {
  const [salt, expectedHash] = (storedHash ?? unknownAccountHash).split(":");
  const submittedKey = await deriveKey(password, salt);
  return timingSafeEqual(submittedKey, Buffer.from(expectedHash, "hex")) && storedHash !== undefined;
}
