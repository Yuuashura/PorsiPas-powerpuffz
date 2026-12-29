import type { Pool, PoolClient } from "pg";
import { formatWait } from "../../shared/accounts";

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
const banMs = 2 * 60 * minuteMs;
const maxPerMinute = 10;
const maxPerDay = 30;

export type CodeRefusal = { status: number; field?: string; message: string; retryAfter?: number };

/** Wrong codes for one address. `visitors` are the networks they came from, and `bannedUntil` is set by the last allowed mistake. */
export type CodeFailures = {
  minuteEndsAt: Date; minuteFailures: number; dayEndsAt: Date; dayFailures: number; bannedUntil: Date | null; visitors: string[];
};

const nothingYet: CodeFailures = {
  minuteEndsAt: new Date(0), minuteFailures: 0, dayEndsAt: new Date(0), dayFailures: 0, bannedUntil: null, visitors: [],
};

/** Adds one failure to a running period, or starts a new period with it. */
function countIn(endsAt: Date, failures: number, lengthMs: number, now: Date) {
  return endsAt > now ? { endsAt, failures: failures + 1 } : { endsAt: new Date(now.getTime() + lengthMs), failures: 1 };
}

export function countFailure(current: CodeFailures = nothingYet, visitor: string, now: Date): CodeFailures {
  const minute = countIn(current.minuteEndsAt, current.minuteFailures, minuteMs, now);
  const day = countIn(current.dayEndsAt, current.dayFailures, dayMs, now);
  const visitors = [...new Set([...day.failures > 1 ? current.visitors : [], visitor])];
  // The ban replaces the count, so the address starts a fresh day once the ban is over.
  if (day.failures >= maxPerDay) return { ...nothingYet, bannedUntil: new Date(now.getTime() + banMs), visitors };
  return {
    minuteEndsAt: minute.endsAt, minuteFailures: minute.failures, dayEndsAt: day.endsAt, dayFailures: day.failures, bannedUntil: null, visitors,
  };
}

const secondsUntil = (moment: Date | null, now: Date) => moment ? Math.max(0, Math.ceil((moment.getTime() - now.getTime()) / 1000)) : 0;

/** The form counts down beside this text, so the text itself names no remaining time. */
export function describeBan(seconds: number): CodeRefusal {
  return {
    status: 429, retryAfter: seconds,
    message: `Sudah ${maxPerDay} kali salah memasukkan kode OTP. Login dan kode baru untuk email ini diblokir ${formatWait(banMs / 1000)}.`,
  };
}

/** Returns why no code may be entered now, or undefined. */
export function codeEntryLimit(failures: CodeFailures | undefined, now: Date): CodeRefusal | undefined {
  if (!failures) return;
  const ban = secondsUntil(failures.bannedUntil, now);
  if (ban) return { ...describeBan(ban), field: "code" };
  const wait = secondsUntil(failures.minuteEndsAt, now);
  if (!wait || failures.minuteFailures < maxPerMinute) return;
  return { status: 429, field: "code", retryAfter: wait, message: `Sudah ${maxPerMinute} kali salah dalam 1 menit. Tunggu sampai hitungan selesai.` };
}

/** Everything about one address waits in line, so parallel requests cannot pass a limit together. */
export async function lockAddress(client: PoolClient, email: string) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [email]);
}

export async function readCodeFailures(database: Pool | PoolClient, email: string) {
  const { rows } = await database.query<CodeFailures>(
    `SELECT minute_ends_at AS "minuteEndsAt", minute_failures AS "minuteFailures", day_ends_at AS "dayEndsAt",
            day_failures AS "dayFailures", banned_until AS "bannedUntil", visitors
     FROM code_failures WHERE email = $1`, [email],
  );
  return rows[0] as CodeFailures | undefined;
}

export async function saveCodeFailures(client: PoolClient, email: string, failures: CodeFailures) {
  await client.query(
    `INSERT INTO code_failures (email, minute_ends_at, minute_failures, day_ends_at, day_failures, banned_until, visitors)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (email) DO UPDATE SET minute_ends_at = $2, minute_failures = $3, day_ends_at = $4, day_failures = $5,
       banned_until = $6, visitors = $7`,
    [email, failures.minuteEndsAt, failures.minuteFailures, failures.dayEndsAt, failures.dayFailures, failures.bannedUntil, failures.visitors],
  );
}

export async function forgetCodeFailures(client: PoolClient, email: string) {
  await client.query("DELETE FROM code_failures WHERE email = $1", [email]);
}

/** Seconds until an address may receive or enter codes again. */
export async function bannedSeconds(database: Pool | PoolClient, email: string) {
  return secondsUntil((await readCodeFailures(database, email))?.bannedUntil ?? null, new Date());
}

/**
 * The ban on signing in only covers the networks that entered the wrong codes. Anyone can ask for a code to a foreign address,
 * so banning every network would let a stranger lock the owner out.
 */
export async function signInBan(pool: Pool, email: string, visitor: string) {
  const failures = await readCodeFailures(pool, email);
  return failures?.visitors.includes(visitor) ? secondsUntil(failures.bannedUntil, new Date()) : 0;
}
