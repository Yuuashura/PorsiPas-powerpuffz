import type { Router } from "express";
import type { Pool } from "pg";
import { isOperationCount, type MorningCount } from "../../shared/operations";
import type { DraftSelection } from "../../shared/planning";
import { MAX_PLANNED_TRAYS } from "../../shared/production";
import { parseClosingSelections, readClosing, saveClosing } from "./closing";
import { mountCatalog } from "./catalog";
import { changeSaleSources, parsePortions, readSaleSources } from "./bread-stock";
import { parseImportedHistory, readForecasts, saveImportedHistory, saveManualForecast } from "./forecast";
import { confirmMorning, readOperationDay, recordSale, recordStockout, startNextDay } from "./operations";
import { saveProductionDraft } from "./planning";
import { readDashboard } from "./production";
import { closeProductionPlan, confirmProductionStage, readProduction } from "./production-stages";
import { mountOlahan } from "./olahan";
import { mountReports } from "./reports";

import { workspaceId } from "../workspace";
import { isBusinessDate, isOperationId, sendOperationResult } from "../http";

export function mountPlanningFlow(api: Router, pool: Pool) {
  mountCatalog(api, pool);
  api.param("date", (_request, response, next, date: string) => {
    if (!isBusinessDate(date)) {
      return response.status(400).json({ message: "Tanggal operasional tidak valid." });
    }
    next();
  });
  mountReports(api, pool);

  api.get("/dashboard", async (_request, response) => {
    response.json(await readDashboard(pool, workspaceId(response)));
  });

  api.get("/closing", async (_request, response) => {
    response.json(await readClosing(pool, workspaceId(response)));
  });

  api.post("/closing/:date", async (request, response) => {
    const selections = parseClosingSelections(request.body?.selections);
    if (!selections) return response.status(400).json({ message: "Isi jumlah untuk tiap pilihan dengan bilangan bulat mulai dari 0." });

    const { status, ...result } = await saveClosing(pool, workspaceId(response), request.params.date, selections);
    return response.status(status).json(result);
  });

  api.get("/operation-days/current", async (_request, response) => {
    response.json(await readOperationDay(pool, workspaceId(response)));
  });

  api.get("/forecast", async (_request, response) => {
    response.json(await readForecasts(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/history", async (request, response) => {
    const { productCode, history } = request.body ?? {};
    const entries = parseImportedHistory(history);
    if (typeof productCode !== "string" || !entries) {
      return response.status(400).json({ message: "Periksa produk, tanggal, dan jumlah penjualan historis." });
    }
    return sendOperationResult(response,
      await saveImportedHistory(pool, workspaceId(response), request.params.date, productCode, entries));
  });

  api.post("/operation-days/:date/forecast", async (request, response) => {
    const code: unknown = request.body?.productCode;
    const units: unknown = request.body?.units;
    if (typeof code !== "string" || !isOperationCount(units)) {
      return response.status(400).json({ message: "Pilih produk dan masukkan perkiraan dalam bilangan bulat mulai dari 0." });
    }
    const { status, ...result } = await saveManualForecast(pool, workspaceId(response), request.params.date, code, units);
    return response.status(status).json(result);
  });

  api.get("/production", async (_request, response) => {
    response.json(await readProduction(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/production-draft", async (request, response) => {
    const submitted: unknown = request.body?.selections;
    const acknowledge: unknown = request.body?.acknowledgeShortage;
    if (!Array.isArray(submitted) || !submitted.length || typeof acknowledge !== "boolean") {
      return response.status(400).json({ message: "Pilih jumlah loyang untuk produk yang direncanakan." });
    }
    const selections: DraftSelection[] = [];
    for (const item of submitted) {
      const productCode: unknown = item?.productCode;
      const trays: unknown = item?.trays;
      const previousTrays: unknown = item?.previousTrays;
      const usedTrays: unknown = item?.usedTrays;
      if (typeof productCode !== "string" || !productCode || !isOperationCount(trays) || trays > MAX_PLANNED_TRAYS
        || (previousTrays !== null && !isOperationCount(previousTrays)) || !isOperationCount(usedTrays)) {
        return response.status(400).json({ message: "Jumlah loyang harus berupa bilangan bulat dalam rentang rencana." });
      }
      selections.push({ productCode, trays, previousTrays, usedTrays });
    }
    const { status, ...result } = await saveProductionDraft(pool, workspaceId(response), request.params.date, selections, acknowledge);
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/production-close", async (request, response) => {
    const code: unknown = request.body?.productCode;
    if (typeof code !== "string") return response.status(400).json({ message: "Pilih produk yang ingin ditutup rencananya." });
    const { status, ...result } = await closeProductionPlan(pool, workspaceId(response), request.params.date, code);
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/production-stage", async (request, response) => {
    const { id, productCode, trays, units, usage } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !isOperationCount(trays)
      || trays < 1 || trays > MAX_PLANNED_TRAYS || !isOperationCount(units)
      || !usage || typeof usage !== "object" || Array.isArray(usage)) {
      return response.status(400).json({ message: "Isi loyang, jumlah roti jadi, dan pemakaian bahan dalam bilangan bulat." });
    }
    const amounts: [string, number][] = [];
    for (const [materialCode, grams] of Object.entries(usage)) {
      if (!isOperationCount(grams)) return response.status(400).json({ message: "Pemakaian bahan harus dalam gram dan minimal 0." });
      amounts.push([materialCode, grams]);
    }
    const { status, ...result } = await confirmProductionStage(pool, workspaceId(response), request.params.date, {
      id, productCode, trays, units, usage: Object.fromEntries(amounts),
    });
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/morning", async (request, response) => {
    const submitted: unknown = request.body?.counts;
    if (!Array.isArray(submitted)) return response.status(400).json({ message: "Isi jumlah layak jual untuk setiap produk." });
    const counts: MorningCount[] = [];
    for (const item of submitted) {
      const productCode: unknown = item?.productCode;
      const units: unknown = item?.units;
      if (typeof productCode !== "string" || !isOperationCount(units)) {
        return response.status(400).json({ message: "Masukkan jumlah layak jual dalam bilangan bulat mulai dari 0." });
      }
      counts.push({ productCode, units });
    }
    const { status, ...result } = await confirmMorning(pool, workspaceId(response), request.params.date, counts);
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/sales", async (request, response) => {
    const id: unknown = request.body?.id;
    const productCode: unknown = request.body?.productCode;
    const units: unknown = request.body?.units;
    if (!isOperationId(id)
      || typeof productCode !== "string" || !isOperationCount(units) || units === 0) {
      return response.status(400).json({ message: "Pilih produk dan masukkan jumlah penjualan dalam bilangan bulat lebih dari 0." });
    }
    const portions = request.body?.portions === undefined ? undefined : parsePortions(request.body.portions);
    if (portions === null) return response.status(400).json({ message: "Isi jumlah roti dari setiap asal stok." });
    const { status, ...result } = await recordSale(pool, workspaceId(response), request.params.date, { id, productCode, units, portions });
    return response.status(status).json(result);
  });

  api.get("/operation-days/:date/sale-sources/:code", async (request, response) => {
    response.json(await readSaleSources(pool, workspaceId(response), request.params.date, request.params.code));
  });
  api.put("/operation-days/:date/sale-sources/:code/:id", async (request, response) => {
    const portions = parsePortions(request.body?.portions);
    if (!isOperationId(request.params.id) || !portions) return response.status(400).json({ message: "Isi sumber roti yang benar." });
    const { status, ...result } = await changeSaleSources(pool, workspaceId(response), request.params.date, request.params.code, request.params.id, portions);
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/stockout", async (request, response) => {
    const productCode: unknown = request.body?.productCode;
    const unmetUnits: unknown = request.body?.unmetUnits;
    if (typeof productCode !== "string" || (unmetUnits !== null && !isOperationCount(unmetUnits))) {
      return response.status(400).json({ message: "Isi permintaan tambahan dalam bilangan bulat mulai dari 0 atau biarkan kosong." });
    }
    const { status, ...result } = await recordStockout(pool, workspaceId(response), request.params.date, productCode, unmetUnits);
    return response.status(status).json(result);
  });

  api.post("/operation-days/:date/next", async (request, response) => {
    const { status, ...result } = await startNextDay(pool, workspaceId(response), request.params.date);
    return response.status(status).json(result);
  });

  mountOlahan(api, pool);
}
