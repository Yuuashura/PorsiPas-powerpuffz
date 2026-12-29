import type { Request } from "express";
import { addressGroup, attemptCounter } from "../request-limit";

const maxFailures = 5;

export type SignInFailures = ReturnType<typeof countSignInFailures>;

/**
 * Counted per visitor and typed name, so a stranger's guesses never lock the owner out on another connection.
 * An email and its username count apart. One shared count would tell a stranger that the two belong together.
 */
export function countSignInFailures() {
  const failures = attemptCounter(maxFailures);
  const key = (request: Request, name: string) => `${addressGroup(request.ip)} ${name}`;
  return {
    add: (request: Request, name: string) => failures.add(key(request, name)),
    left: (request: Request, name: string) => failures.left(key(request, name)),
    waitSeconds: (request: Request, name: string) => failures.waitSeconds(key(request, name)),
    clear: (request: Request, name: string) => failures.clear(key(request, name)),
  };
}
