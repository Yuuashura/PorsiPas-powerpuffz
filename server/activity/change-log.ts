import type { RequestHandler } from "express";
import type { Pool } from "pg";
import { workspaceId } from "../session-context";
import { recordQuietly } from "./activity-log";
import { planningChanges } from "./planning-changes";
import { shiftChanges } from "./shift-changes";
import { shopChanges } from "./shop-changes";

const descriptions = Object.entries({ ...shopChanges, ...planningChanges, ...shiftChanges }).map(([route, describe]) => {
  const [method, path] = route.split(" ");
  return { method, segments: path.split("/"), describe };
});

function matchSegments(expected: string[], actual: string[]) {
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, segment] of expected.entries()) {
    if (segment.startsWith(":")) params[segment.slice(1)] = actual[index];
    else if (segment !== actual[index]) return null;
  }
  return params;
}

/** The router decodes an address before it looks up a code, so the history has to read the same one. */
function readSegments(path: string) {
  try {
    return path.split("/").map(decodeURIComponent);
  } catch {
    // The router refuses a broken address, so there is nothing to note.
    return [];
  }
}

export function findDescription(method: string, path: string) {
  const actual = readSegments(path);
  for (const { segments, describe, method: expected } of descriptions) {
    const params = expected === method ? matchSegments(segments, actual) : null;
    if (params) return { describe, params };
  }
}

/** Notes every successful change in one place, so the routes stay about their own work. The answer waits for the note, so the history is complete as soon as the page reads it again. */
export function recordChanges(pool: Pool): RequestHandler {
  return async (request, response, next) => {
    const found = findDescription(request.method, request.path);
    if (!found) return next();
    const bakeryId = workspaceId(response);
    const finish = await found.describe({ pool, bakeryId, params: found.params, body: request.body ?? {} });

    async function note() {
      const entry = await finish();
      if (!entry) return;
      // Sales, stages and stock counts keep their ids apart, so the same id may appear once in each of them.
      const operationId = entry.operationId && `${request.method} ${request.path} ${entry.operationId}`;
      await recordQuietly(pool, request, bakeryId, { kind: "change", ...entry, operationId });
    }
    const answer = response.json.bind(response);
    response.json = (body) => {
      const noted = response.statusCode < 400 ? note().catch((error) => console.error("PorsiPas riwayat:", error)) : Promise.resolve();
      void noted.then(() => answer(body));
      return response;
    };
    next();
  };
}
