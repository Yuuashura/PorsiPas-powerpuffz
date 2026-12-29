export type CodeRequest = { token: string; email: string };

/** The request travels in the history entry, so it survives a reload while the visitor opens their mail app and never shows in the address. */
export function readCodeRequest(state: unknown): CodeRequest | null {
  if (typeof state !== "object" || state === null) return null;
  const { token, email } = state as Partial<CodeRequest>;
  return typeof token === "string" && typeof email === "string" ? { token, email } : null;
}
