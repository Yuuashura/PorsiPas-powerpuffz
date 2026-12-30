import { readCodeRequest, type CodeRequest } from "../access/code-request";

/** `proof` is the confirmed code of the current address. `request` is the code that was sent last and still has to be entered. */
export type EmailChange = { proof: string | null; request: CodeRequest | null };

/** Travels in the history entry like every other code request, so a reload continues at the same step. */
export const emailChangeState = ({ proof, request }: EmailChange) => ({ ...request, proof });

export function readEmailChange(state: unknown): EmailChange {
  const proof = typeof state === "object" && state !== null && "proof" in state && typeof state.proof === "string" ? state.proof : null;
  return { proof, request: readCodeRequest(state) };
}
