import type { Response } from "express";

export function isOperationId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function isBusinessDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const businessDate = new Date(value);
  return Number.isFinite(businessDate.getTime()) && businessDate.toISOString().slice(0, 10) === value;
}

export function sendOperationResult(response: Response, { status, ...body }: { status: number; message?: string }) {
  return response.status(status).json(body);
}
