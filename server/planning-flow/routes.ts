import type { Router } from "express";
import type { Pool } from "pg";
import { isIntegerInRange } from "../../shared/counts";
import { isOperationCount, type MorningCount } from "../../shared/operations";
import type { DraftSelection } from "../../shared/planning";
import { MAX_PLANNED_TRAYS } from "../../shared/production";
import { parseClosingSelections, readClosing, saveClosing } from "./closing";
import { mountCatalog } from "./catalog";
import { changeSaleSources, parsePortions, readSaleSources } from "./bread-stock";
import { parseImportedHistory, readForecasts, saveImportedHistory, saveManualForecast } from "./forecast";
import { cancelSale, confirmMorning, readOperationDay, recordSale, recordStockout, startNextDay } from "./operations";
import { saveProductionDraft } from "./planning";
import { readDashboard } from "./production";
import { closeProductionPlan, confirmProductionStage, readProduction } from "./production-stages";
import { mountOlahan } from "./olahan";
import { mountReports } from "./reports";

import { workspaceId } from "../workspace";
import { isBusinessDate, isOperationId, refuse, sendOperationResult } from "../http";

function parseDraftSelection(item: Partial<DraftSelection> | null): DraftSelection | null {
  if (!item) return null;
  const { productCode, trays, previousTrays, usedTrays } = item;
  if (typeof productCode !== "string" || !productCode || !isIntegerInRange(trays, 0, MAX_PLANNED_TRAYS)) return null;
  if (previousTrays !== null && !isOperationCount(previousTrays)) return null;
  if (!isOperationCount(usedTrays)) return null;
  return { productCode, trays, previousTrays, usedTrays };
}

function parseMaterialAmounts(usage: object) {
  const amounts: [string, number][] = [];
  for (const [materialCode, grams] of Object.entries(usage)) {
    if (!isOperationCount(grams)) return null;
    amounts.push([materialCode, grams]);
  }
  return Object.fromEntries(amounts);
}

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

    return sendOperationResult(response, await saveClosing(pool, workspaceId(response), request.params.date, selections));
  });

  api.get("/operation-days/current", async (_request, response) => {
    response.json(await readOperationDay(pool, workspaceId(response)));
  });

  api.get("/forecast", async (_request, response) => {
    response.json(await readForecasts(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/history", async (request, response) => {
    const { productCode, history } = request.body ?? {};
    if (typeof productCode !== "string") return refuse(response, "Pilih produk untuk riwayat ini.");
    const entries = parseImportedHistory(history);
    if (typeof entries === "string") return refuse(response, entries);
    return sendOperationResult(response,
      await saveImportedHistory(pool, workspaceId(response), request.params.date, productCode, entries));
  });

  api.post("/operation-days/:date/forecast", async (request, response) => {
    const code: unknown = request.body?.productCode;
    const units: unknown = request.body?.units;
    if (typeof code !== "string" || !isOperationCount(units)) {
      return response.status(400).json({ message: "Pilih produk dan masukkan perkiraan dalam bilangan bulat mulai dari 0." });
    }
    return sendOperationResult(response,
      await saveManualForecast(pool, workspaceId(response), request.params.date, code, units));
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
    return sendOperationResult(response, await confirmMorning(pool, workspaceId(response), request.params.date, counts));
  });

  api.post("/operation-days/:date/next", async (request, response) => {
    return sendOperationResult(response, await startNextDay(pool, workspaceId(response), request.params.date));
  });

  mountProductionRoutes(api, pool);
  mountSalesRoutes(api, pool);
  mountOlahan(api, pool);
}

function mountProductionRoutes(api: Router, pool: Pool) {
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
      const selection = parseDraftSelection(item);
      if (!selection) {
        return response.status(400).json({ message: "Jumlah loyang harus berupa bilangan bulat dalam rentang rencana." });
      }
      selections.push(selection);
    }
    return sendOperationResult(response,
      await saveProductionDraft(pool, workspaceId(response), request.params.date, selections, acknowledge));
  });

  api.post("/operation-days/:date/production-close", async (request, response) => {
    const code: unknown = request.body?.productCode;
    if (typeof code !== "string") return response.status(400).json({ message: "Pilih produk yang ingin ditutup rencananya." });
    return sendOperationResult(response, await closeProductionPlan(pool, workspaceId(response), request.params.date, code));
  });

  api.post("/operation-days/:date/production-stage", async (request, response) => {
    const { id, productCode, trays, units, usage } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !isIntegerInRange(trays, 1, MAX_PLANNED_TRAYS) || !isOperationCount(units)
      || !usage || typeof usage !== "object" || Array.isArray(usage)) {
      return response.status(400).json({ message: "Isi loyang, jumlah roti jadi, dan pemakaian bahan dalam bilangan bulat." });
    }
    const amounts = parseMaterialAmounts(usage);
    if (!amounts) return response.status(400).json({ message: "Pemakaian bahan harus dalam gram dan minimal 0." });
    return sendOperationResult(response, await confirmProductionStage(pool, workspaceId(response), request.params.date, {
      id, productCode, trays, units, usage: amounts,
    }));
  });
}

function mountSalesRoutes(api: Router, pool: Pool) {
  api.post("/operation-days/:date/sales", async (request, response) => {
    const { id, productCode, units, portions: submitted }: {
      id?: unknown; productCode?: unknown; units?: unknown; portions?: unknown;
    } = request.body ?? {};
    if (!isOperationId(id)
      || typeof productCode !== "string" || !isOperationCount(units) || units === 0) {
      return response.status(400).json({ message: "Pilih produk dan masukkan jumlah penjualan dalam bilangan bulat lebih dari 0." });
    }
    const portions = submitted === undefined ? undefined : parsePortions(submitted);
    if (portions === null) return response.status(400).json({ message: "Isi jumlah roti dari setiap asal stok." });
    return sendOperationResult(response,
      await recordSale(pool, workspaceId(response), request.params.date, { id, productCode, units, portions }));
  });

  api.delete("/operation-days/:date/sales/:id", async (request, response) => {
    if (!isOperationId(request.params.id)) return refuse(response, "Pilih penjualan yang ingin dibatalkan.");
    return sendOperationResult(response, await cancelSale(pool, workspaceId(response), request.params.date, request.params.id));
  });

  api.get("/operation-days/:date/sale-sources/:code", async (request, response) => {
    response.json(await readSaleSources(pool, workspaceId(response), request.params.date, request.params.code));
  });
  api.put("/operation-days/:date/sale-sources/:code/:id", async (request, response) => {
    const portions = parsePortions(request.body?.portions);
    if (!isOperationId(request.params.id) || !portions) return response.status(400).json({ message: "Isi sumber roti yang benar." });
    return sendOperationResult(response, await changeSaleSources(
      pool, workspaceId(response), request.params.date, request.params.code, request.params.id, portions,
    ));
  });

  api.post("/operation-days/:date/stockout", async (request, response) => {
    const productCode: unknown = request.body?.productCode;
    const unmetUnits: unknown = request.body?.unmetUnits;
    if (typeof productCode !== "string" || (unmetUnits !== null && !isOperationCount(unmetUnits))) {
      return response.status(400).json({ message: "Isi permintaan tambahan dalam bilangan bulat mulai dari 0 atau biarkan kosong." });
    }
    return sendOperationResult(response,
      await recordStockout(pool, workspaceId(response), request.params.date, productCode, unmetUnits));
  });
}
