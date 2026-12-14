import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { catalogCode } from "../shared/catalog";
import { isStockGrams, MAX_STOCK_NOTE_LENGTH, type StockAdjustment } from "../shared/inventory";
import { isBreadCount } from "../shared/shifts";
import { mountCatalog } from "./catalog";
import { confirmDrying, readDrying } from "./drying";
import { adjustMaterialStock, readInventory, readMaterials } from "./inventory";
import { readProductionReport } from "./reports";
import { endShift } from "./shift-closing";
import { parseShiftSubmission, validDate, validOperationId } from "./shift-input";
import { readProductionDashboard, recordProduction, startProductionDay } from "./shifts";
import { mountBakeryProfile, mountWorkspaceAccess, workspaceId } from "./workspace";

export function createApi(pool: Pool) {
  const api = express.Router();
  api.use("/catalog", express.json({ limit: "800kb" }));
  api.use(express.json({ limit: "64kb" }));
  mountWorkspaceAccess(api, pool);
  mountBakeryProfile(api, pool);
  mountCatalog(api, pool);

  api.param("date", (_request, response, next, date: string) => {
    if (!validDate(date)) return response.status(400).json({ message: "Tanggal operasional tidak valid." });
    next();
  });

  api.param("shift", (_request, response, next, shift: string) => {
    if (!/^[1-9]\d*$/.test(shift) || !isStockGrams(Number(shift))) {
      return response.status(400).json({ message: "Nomor shift tidak valid." });
    }
    next();
  });

  api.get("/dashboard", async (_request, response) => {
    response.json(await readProductionDashboard(pool, workspaceId(response)));
  });

  api.post("/shifts/start", async (_request, response) => {
    const { status, ...result } = await startProductionDay(pool, workspaceId(response));
    return response.status(status).json(result);
  });

  api.post("/shifts/:date/:shift/production", async (request, response) => {
    const { id, productCode, producedUnits } = request.body ?? {};
    if (!validOperationId(id) || typeof productCode !== "string" || !catalogCode.test(productCode)
      || !isBreadCount(producedUnits) || producedUnits === 0) {
      return response.status(400).json({ message: "Pilih jenis roti dan isi jumlah yang selesai dibuat." });
    }
    const { status, ...result } = await recordProduction(pool, workspaceId(response), request.params.date, Number(request.params.shift),
      { id, productCode, producedUnits });
    return response.status(status).json(result);
  });

  api.post("/shifts/:date/:shift/end", async (request, response) => {
    const submission = parseShiftSubmission(request.body ?? {});
    if (!submission) return response.status(400).json({ message: "Periksa hitungan stok, jumlah yang diolah, dan pemakaian bahan." });
    const { status, ...result } = await endShift(pool, workspaceId(response), request.params.date, Number(request.params.shift), submission);
    return response.status(status).json(result);
  });

  api.get("/inventory", async (_request, response) => {
    response.json(await readInventory(pool, workspaceId(response)));
  });

  api.get("/inventory/materials", async (_request, response) => {
    response.json(await readMaterials(pool, workspaceId(response)));
  });

  api.post("/inventory/adjustments", async (request, response) => {
    const { id, materialCode, kind, grams, expectedGrams, note: submittedNote } = request.body ?? {};
    if (!validOperationId(id) || typeof materialCode !== "string" || !catalogCode.test(materialCode) || !isStockGrams(grams)
      || (submittedNote !== undefined && typeof submittedNote !== "string")) {
      return response.status(400).json({ message: "Pilih bahan dan isi jumlah stok dalam gram utuh." });
    }
    const note = typeof submittedNote === "string" ? submittedNote.trim() : "";
    const fields = { id, materialCode, grams, note };
    let adjustment: StockAdjustment;
    if (kind === "receipt" && grams > 0 && note.length <= MAX_STOCK_NOTE_LENGTH) {
      adjustment = { ...fields, kind };
    } else if (kind === "correction" && isStockGrams(expectedGrams) && note && note.length <= MAX_STOCK_NOTE_LENGTH) {
      adjustment = { ...fields, kind, expectedGrams };
    } else {
      return response.status(400).json({ message: "Isi jumlah masuk lebih dari 0 atau sertakan alasan untuk koreksi stok." });
    }
    const { status, ...result } = await adjustMaterialStock(pool, workspaceId(response), adjustment);
    return response.status(status).json(result);
  });

  api.get("/drying", async (_request, response) => {
    response.json(await readDrying(pool, workspaceId(response)));
  });

  api.post("/drying/:id/confirm", async (request, response) => {
    const packages: unknown = request.body?.outputPackages;
    if (!isBreadCount(packages)) return response.status(400).json({ message: "Isi hasil roti kering dalam bungkus utuh." });
    const { status, ...result } = await confirmDrying(pool, workspaceId(response), request.params.id, packages);
    return response.status(status).json(result);
  });

  api.get("/reports", async (request, response) => {
    const { date } = request.query;
    if (date !== undefined && !validDate(date)) return response.status(400).json({ message: "Tanggal laporan tidak valid." });
    return response.json(await readProductionReport(pool, workspaceId(response), date));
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
