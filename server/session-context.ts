import type { Response } from "express";
import type { OperationMode, Session } from "../shared/workspace";

/** What requireSession and requireBakery in access/sessions.ts found out about the visitor. Every route after them reads it here. */
export function currentSession(response: Response): Session {
  return response.locals.session;
}

export function workspaceId(response: Response): string {
  return response.locals.bakeryId;
}

export function operationMode(response: Response): OperationMode {
  return response.locals.operationMode;
}
