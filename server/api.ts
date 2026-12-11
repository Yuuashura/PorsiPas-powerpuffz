import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { MAX_DRY_PIECES } from "../shared/contracts";
import { parseClosingSelections, readClosing, saveClosing } from "./closing";
import { confirmDrying, readDrying, readDryStock } from "./drying";
import { readDashboard } from "./production";

const LOCAL_BAKERY = "dapur-unyil";

export function createApi(pool: Pool) {
  const api = express.Router();
  api.use(express.json({ limit: "8kb" }));

  api.get("/dashboard", async (_request, response) => {
    response.json(await readDashboard(pool, LOCAL_BAKERY));
  });

  api.get("/closing", async (_request, response) => {
    response.json(await readClosing(pool, LOCAL_BAKERY));
  });

  api.post("/closing/:date", async (request, response) => {
    const date = request.params.date;
    const parsedDate = new Date(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== date || date.startsWith("0000")) {
      return response.status(400).json({ message: "Tanggal operasional tidak valid." });
    }
    const selections = parseClosingSelections(request.body?.selections);
    if (!selections) return response.status(400).json({ message: "Isi jumlah untuk tiap pilihan dengan bilangan bulat mulai dari 0." });

    const { status, ...result } = await saveClosing(pool, LOCAL_BAKERY, date, selections);
    return response.status(status).json(result);
  });

  api.get("/drying", async (_request, response) => {
    response.json(await readDrying(pool, LOCAL_BAKERY));
  });

  api.post("/drying/:id/confirm", async (request, response) => {
    const pieces: unknown = request.body?.outputPieces;
    if (typeof pieces !== "number" || !Number.isInteger(pieces) || pieces < 0
      || pieces > MAX_DRY_PIECES) {
      return response.status(400).json({ message: "Masukkan jumlah keping dalam bilangan bulat dari 0 sampai 1.000.000." });
    }

    const outcome = await confirmDrying(pool, LOCAL_BAKERY, request.params.id, pieces);
    if (outcome === "missing") {
      return response.status(404).json({ message: "Catatan pengolahan tidak ditemukan." });
    }
    if (outcome !== "saved") {
      const message = outcome === "empty"
        ? "Pilih roti sisa untuk diolah sebelum mencatat hasilnya."
        : "Hasil pengolahan sudah dikonfirmasi dengan jumlah berbeda. Muat ulang untuk melihat hasilnya.";
      return response.status(409).json({ message });
    }

    return response.json({ outputPieces: pieces, dryStockPieces: await readDryStock(pool, LOCAL_BAKERY) });
  });

  api.use((_request, response) => {
    response.status(404).json({ message: "Halaman API tidak ditemukan." });
  });

  const onError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.status === 400 || error.status === 413) {
      response.status(error.status).json({ message: "Data yang dikirim tidak valid." });
      return;
    }
    console.error("PorsiPas API:", error.message);
    response.status(503).json({ message: "Database belum dapat diakses. Coba lagi setelah PostgreSQL berjalan." });
  };
  api.use(onError);

  return api;
}
