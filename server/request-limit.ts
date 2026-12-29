import type { RequestHandler } from "express";

const windowMinutes = 15;

/** One IPv6 connection usually owns a whole /64, so changing the last half of the address must not reset its count. */
export function addressGroup(address = "") {
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.split("::").map((part) => part ? part.split(":") : []);
  const groups = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill("0"), ...tail] : head;
  return groups.slice(0, 4).join(":");
}

// ponytail: counts live in this process and reset on restart. Move them to a shared store once several server processes run.
export function limitRequests(limit: number): RequestHandler {
  let counts = new Map<string, number>();
  let windowEnds = 0;
  return (request, response, next) => {
    const now = Date.now();
    if (now >= windowEnds) {
      counts = new Map();
      windowEnds = now + windowMinutes * 60_000;
    }
    const address = addressGroup(request.ip);
    const used = (counts.get(address) ?? 0) + 1;
    counts.set(address, used);
    if (used <= limit) return next();
    const minutes = Math.ceil((windowEnds - now) / 60_000);
    response.status(429).set("Retry-After", String(minutes * 60))
      .json({ message: `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.` });
  };
}
