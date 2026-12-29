import type { RequestHandler, Response } from "express";

const windowMs = 15 * 60_000;

/** One IPv6 connection usually owns a whole /64, so changing the last half of the address must not reset its count. */
export function addressGroup(address = "") {
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.split("::").map((part) => part ? part.split(":") : []);
  const groups = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill("0"), ...tail] : head;
  return groups.slice(0, 4).join(":");
}

// ponytail: counts live in this process and reset on restart. Move them to a shared store once several server processes run.
/** Counts attempts per key. A key is free again 15 minutes after its first attempt. */
export function attemptCounter(limit: number) {
  const attempts = new Map<string, { used: number; freeAt: number }>();

  // Every key waits equally long, so the oldest ones come first and the rest can be skipped.
  function forgetExpired(now: number) {
    for (const [key, { freeAt }] of attempts) {
      if (freeAt > now) return;
      attempts.delete(key);
    }
  }

  return {
    add(key: string) {
      const now = Date.now();
      forgetExpired(now);
      const { used, freeAt } = attempts.get(key) ?? { used: 0, freeAt: now + windowMs };
      attempts.set(key, { used: used + 1, freeAt });
    },
    clear(key: string) { attempts.delete(key); },
    left: (key: string) => Math.max(0, limit - (attempts.get(key)?.used ?? 0)),
    /** Seconds until the key may try again, or 0 when it still has attempts left. */
    waitSeconds(key: string) {
      const current = attempts.get(key);
      return current && current.used >= limit ? Math.max(0, Math.ceil((current.freeAt - Date.now()) / 1000)) : 0;
    },
  };
}

/** Forms that show a countdown pass the field they listen to. Others need the time inside the message. */
export function refuseUntil(response: Response, seconds: number, field?: string) {
  const advice = field ? "Tunggu sampai hitungan selesai." : `Coba lagi dalam ${Math.ceil(seconds / 60)} menit.`;
  return response.status(429).set("Retry-After", String(seconds))
    .json({ message: `Terlalu banyak percobaan. ${advice}`, retryAfter: seconds, field });
}

export function limitRequests(limit: number, field?: string): RequestHandler {
  const requests = attemptCounter(limit);
  return (request, response, next) => {
    const address = addressGroup(request.ip);
    const wait = requests.waitSeconds(address);
    if (wait) return void refuseUntil(response, wait, field);
    requests.add(address);
    next();
  };
}
