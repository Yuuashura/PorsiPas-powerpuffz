import type { ErrorRequestHandler, Response } from "express";

export function isOperationId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function isBusinessDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const businessDate = new Date(value);
  return Number.isFinite(businessDate.getTime()) && businessDate.toISOString().slice(0, 10) === value;
}

export function trimText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function refuse(response: Response, message: string) {
  return response.status(400).json({ message });
}

function describeFailure(error: { status?: number; code?: unknown }) {
  // The body could not be read, was too large, or came in an encoding nobody asked for.
  const refused = [400, 413, 415].find((status) => status === error.status);
  if (refused) return { status: refused, message: "Data yang dikirim tidak valid." };
  // PostgreSQL groups refused values under class 22 and conflicts with saved rows under class 23.
  const errorClass = typeof error.code === "string" ? error.code.slice(0, 2) : "";
  if (errorClass === "22") return { status: 400, message: "Ada isian yang tidak bisa disimpan. Periksa kembali teks dan angkanya." };
  if (errorClass === "23") return { status: 409, message: "Isian bertentangan dengan catatan yang sudah ada. Muat ulang lalu periksa kembali." };
  return { status: 503, message: "Database belum menjawab. Tunggu sebentar, lalu coba lagi." };
}

export const handleApiError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) return next(error);
  const { status, message } = describeFailure(error);
  if (status !== error.status) console.error("PorsiPas API:", error.message);
  response.status(status).json({ message });
};

/** `field` lets the form answer beside one field, and `retryAfter` starts its countdown. */
type OperationResult = { status: number; message?: string; field?: string; retryAfter?: number };

export function sendOperationResult(response: Response, { status, ...body }: OperationResult) {
  return response.status(status).json(body);
}
