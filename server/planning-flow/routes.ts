import type { Response, Router } from "express";
import type { Pool } from "pg";
import { isIntegerInRange, isRecordedUnitCount } from "../../shared/counts";
import { isBusinessDate, type MorningCount } from "../../shared/operations";
import type { DraftSelection } from "../../shared/planning";
import { MAX_PLANNED_TRAYS } from "../../shared/production";
import { workspaceId } from "../session-context";
import { isOperationId, refuse, sendOperationResult } from "../http";
import { parseClosingSelections, readClosing, saveClosing } from "./closing";
import { mountCatalog } from "./catalog";
import type { ProductDay } from "./day-transaction";
import { changeSaleSources, parsePortions, readSaleSources } from "./bread-stock";
import { parseImportedHistory, readForecasts, saveImportedHistory, saveManualForecast } from "./forecast";
import { confirmMorning, correctMorning } from "./morning";
import { cancelSale, readNextDays, readOperationDay, recordSale, recordStockout, startNextDay } from "./operations";
import { saveProductionDraft } from "./planning";
import { readDashboard } from "./dashboard";
import { closeProductionPlan, confirmProductionStage, readProduction } from "./production";
import { mountProcessedStock } from "./processed-stock";
import { mountReports } from "./reports";

function parseDraftSelection(item: Partial<DraftSelection> | null): DraftSelection | null {
  if (!item) return null;
  const { productCode, trays, previousTrays, usedTrays } = item;
  if (typeof productCode !== "string" || !productCode || !isIntegerInRange(trays, 0, MAX_PLANNED_TRAYS)) return null;
  if (previousTrays !== null && !isRecordedUnitCount(previousTrays)) return null;
  if (!isRecordedUnitCount(usedTrays)) return null;
  return { productCode, trays, previousTrays, usedTrays };
}

function parseMaterialAmounts(usage: object) {
  const amounts: [string, number][] = [];
  for (const [materialCode, grams] of Object.entries(usage)) {
    if (!isRecordedUnitCount(grams)) return null;
    amounts.push([materialCode, grams]);
  }
  return Object.fromEntries(amounts);
}

const productDay = (response: Response, date: string, code: string): ProductDay => ({ bakeryId: workspaceId(response), date, code });

const invalidCount = "Masukkan jumlah layak jual dalam bilangan bulat mulai dari 0.";

function mountDayRoutes(api: Router, pool: Pool) {
  api.get("/operation-days/current", async (_request, response) => {
    response.json(await readOperationDay(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/morning", async (request, response) => {
    const submitted: unknown = request.body?.counts;
    if (!Array.isArray(submitted)) return refuse(response, "Isi jumlah layak jual untuk setiap produk.");
    const counts: MorningCount[] = [];
    for (const item of submitted) {
      const productCode: unknown = item?.productCode;
      const units: unknown = item?.units;
      if (typeof productCode !== "string" || !isRecordedUnitCount(units)) return refuse(response, invalidCount);
      counts.push({ productCode, units });
    }
    return sendOperationResult(response, await confirmMorning(pool, workspaceId(response), request.params.date, counts));
  });

  api.put("/operation-days/:date/morning/:code", async (request, response) => {
    const { units, expectedUnits } = request.body ?? {};
    if (!isRecordedUnitCount(units) || !isRecordedUnitCount(expectedUnits)) return refuse(response, invalidCount);
    const { date, code } = request.params;
    return sendOperationResult(response, await correctMorning(pool, productDay(response, date, code), { units, expectedUnits }));
  });

  api.get("/operation-days/:date/next", async (request, response) => {
    response.json(await readNextDays(pool, workspaceId(response), request.params.date));
  });

  api.post("/operation-days/:date/next", async (request, response) => {
    const { date } = request.params;
    const nextDate: unknown = request.body?.nextDate;
    if (!isBusinessDate(nextDate)) return refuse(response, "Pilih tanggal hari berikutnya.");
    return sendOperationResult(response, await startNextDay(pool, workspaceId(response), date, nextDate));
  });
}

function mountForecastRoutes(api: Router, pool: Pool) {
  api.get("/forecast", async (_request, response) => {
    response.json(await readForecasts(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/history", async (request, response) => {
    const { productCode, history } = request.body ?? {};
    if (typeof productCode !== "string") return refuse(response, "Pilih produk untuk riwayat ini.");
    const entries = parseImportedHistory(history);
    if (typeof entries === "string") return refuse(response, entries);
    return sendOperationResult(response, await saveImportedHistory(pool, productDay(response, request.params.date, productCode), entries));
  });

  api.post("/operation-days/:date/forecast", async (request, response) => {
    const code: unknown = request.body?.productCode;
    const units: unknown = request.body?.units;
    if (typeof code !== "string" || !isRecordedUnitCount(units)) {
      return refuse(response, "Pilih produk dan masukkan perkiraan dalam bilangan bulat mulai dari 0.");
    }
    return sendOperationResult(response, await saveManualForecast(pool, productDay(response, request.params.date, code), units));
  });
}

function mountClosingRoutes(api: Router, pool: Pool) {
  api.get("/closing", async (_request, response) => {
    response.json(await readClosing(pool, workspaceId(response)));
  });

  api.post("/closing/:date", async (request, response) => {
    const selections = parseClosingSelections(request.body?.selections);
    if (!selections) return refuse(response, "Isi jumlah untuk tiap pilihan dengan bilangan bulat mulai dari 0.");

    return sendOperationResult(response, await saveClosing(pool, workspaceId(response), request.params.date, selections));
  });
}

function mountProductionRoutes(api: Router, pool: Pool) {
  api.get("/production", async (_request, response) => {
    response.json(await readProduction(pool, workspaceId(response)));
  });

  api.post("/operation-days/:date/production-draft", async (request, response) => {
    const submitted: unknown = request.body?.selections;
    const acknowledge: unknown = request.body?.acknowledgeShortage;
    if (!Array.isArray(submitted) || !submitted.length || typeof acknowledge !== "boolean") {
      return refuse(response, "Pilih jumlah loyang untuk produk yang direncanakan.");
    }
    const selections: DraftSelection[] = [];
    for (const item of submitted) {
      const selection = parseDraftSelection(item);
      if (!selection) {
        return refuse(response, "Jumlah loyang harus berupa bilangan bulat dalam rentang rencana.");
      }
      selections.push(selection);
    }
    return sendOperationResult(response,
      await saveProductionDraft(pool, workspaceId(response), request.params.date, { selections, acknowledgeShortage: acknowledge }));
  });

  api.post("/operation-days/:date/production-close", async (request, response) => {
    const code: unknown = request.body?.productCode;
    if (typeof code !== "string") return refuse(response, "Pilih produk yang ingin ditutup rencananya.");
    return sendOperationResult(response, await closeProductionPlan(pool, workspaceId(response), request.params.date, code));
  });

  api.post("/operation-days/:date/production-stage", async (request, response) => {
    const { id, productCode, trays, units, usage } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !isIntegerInRange(trays, 1, MAX_PLANNED_TRAYS) || !isRecordedUnitCount(units)
      || !usage || typeof usage !== "object" || Array.isArray(usage)) {
      return refuse(response, "Isi loyang, jumlah roti jadi, dan pemakaian bahan dalam bilangan bulat.");
    }
    const amounts = parseMaterialAmounts(usage);
    if (!amounts) return refuse(response, "Pemakaian bahan harus dalam gram dan minimal 0.");
    return sendOperationResult(response, await confirmProductionStage(pool, workspaceId(response), request.params.date, {
      id, productCode, trays, units, usage: amounts,
    }));
  });
}

function mountSalesRoutes(api: Router, pool: Pool) {
  api.post("/operation-days/:date/sales", async (request, response) => {
    const { id, productCode, units } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !isRecordedUnitCount(units) || units === 0) {
      return refuse(response, "Pilih produk dan masukkan jumlah penjualan dalam bilangan bulat lebih dari 0.");
    }
    return sendOperationResult(response, await recordSale(pool, workspaceId(response), request.params.date, { id, productCode, units }));
  });

  api.delete("/operation-days/:date/sales/:id", async (request, response) => {
    if (!isOperationId(request.params.id)) return refuse(response, "Pilih penjualan yang ingin dibatalkan.");
    return sendOperationResult(response, await cancelSale(pool, workspaceId(response), request.params.date, request.params.id));
  });

  api.get("/operation-days/:date/sale-sources/:code", async (request, response) => {
    response.json(await readSaleSources(pool, productDay(response, request.params.date, request.params.code)));
  });
  api.put("/operation-days/:date/sale-sources/:code/:id", async (request, response) => {
    const { date, code, id } = request.params;
    const portions = parsePortions(request.body?.portions);
    if (!isOperationId(id) || !portions) return refuse(response, "Isi sumber roti yang benar.");
    return sendOperationResult(response, await changeSaleSources(pool, productDay(response, date, code), id, portions));
  });

  api.post("/operation-days/:date/stockout", async (request, response) => {
    const productCode: unknown = request.body?.productCode;
    const unmetUnits: unknown = request.body?.unmetUnits;
    if (typeof productCode !== "string" || (unmetUnits !== null && !isRecordedUnitCount(unmetUnits))) {
      return refuse(response, "Isi permintaan yang belum terpenuhi dengan bilangan bulat mulai dari 0, atau kosongkan.");
    }
    return sendOperationResult(response, await recordStockout(pool, productDay(response, request.params.date, productCode), unmetUnits));
  });
}

export function mountPlanningFlow(api: Router, pool: Pool) {
  mountCatalog(api, pool);
  api.param("date", (_request, response, next, date: string) => {
    if (!isBusinessDate(date)) return refuse(response, "Tanggal operasional tidak valid.");
    next();
  });
  api.get("/dashboard", async (_request, response) => {
    response.json(await readDashboard(pool, workspaceId(response)));
  });
  mountDayRoutes(api, pool);
  mountForecastRoutes(api, pool);
  mountProductionRoutes(api, pool);
  mountSalesRoutes(api, pool);
  mountClosingRoutes(api, pool);
  mountProcessedStock(api, pool);
  mountReports(api, pool);
}
