import type { Router } from "express";
import type { Pool } from "pg";
import { isCatalogCode } from "../../shared/catalog";
import { isRecordedUnitCount } from "../../shared/counts";
import type { DryingBatch } from "../../shared/shifts";
import { isBusinessDate } from "../../shared/operations";
import { workspaceId } from "../session-context";
import { isOperationId, refuse, sendOperationResult } from "../http";
import { sendPage } from "../paging";
import { mountCatalog } from "./catalog";
import { confirmDrying, dryingQuery } from "./drying";
import { readProductionReport } from "./reports";
import { endShift } from "./shift-closing";
import { isShiftNumberParameter, parseShiftSubmission } from "./shift-input";
import { readProductionDashboard, recordProduction, startProductionDay } from "./shifts";

function mountParameters(api: Router) {
  api.param("date", (_request, response, next, businessDate: string) => {
    if (!isBusinessDate(businessDate)) return refuse(response, "Tanggal operasional tidak valid.");
    next();
  });

  api.param("shift", (_request, response, next, shiftNumber: string) => {
    if (!isShiftNumberParameter(shiftNumber)) return refuse(response, "Nomor shift tidak valid.");
    next();
  });
}

function mountShifts(api: Router, pool: Pool) {
  api.post("/shifts/start", async (_request, response) =>
    sendOperationResult(response, await startProductionDay(pool, workspaceId(response))));

  api.post("/shifts/:date/:shift/production", async (request, response) => {
    const { id, productCode, producedUnits } = request.body ?? {};
    if (!isOperationId(id) || !isCatalogCode(productCode)
      || !isRecordedUnitCount(producedUnits) || producedUnits === 0) {
      return refuse(response, "Pilih jenis roti dan isi jumlah yang selesai dibuat.");
    }
    const { date, shift } = request.params;
    return sendOperationResult(response,
      await recordProduction(pool, [workspaceId(response), date, Number(shift)], { id, productCode, producedUnits }));
  });

  api.post("/shifts/:date/:shift/end", async (request, response) => {
    const submission = parseShiftSubmission(request.body ?? {});
    if (!submission) return refuse(response, "Periksa hitungan stok, jumlah yang diolah, dan pemakaian bahan.");
    const { date, shift } = request.params;
    return sendOperationResult(response, await endShift(pool, [workspaceId(response), date, Number(shift)], submission));
  });
}

function mountDrying(api: Router, pool: Pool) {
  api.get("/drying", async (request, response) => {
    await sendPage<DryingBatch>(request, response, pool, { text: dryingQuery, values: [workspaceId(response), null] });
  });

  api.post("/drying/:id/confirm", async (request, response) => {
    const outputPackages: unknown = request.body?.outputPackages;
    if (!isRecordedUnitCount(outputPackages)) return refuse(response, "Isi hasil roti kering dalam bungkus utuh.");
    return sendOperationResult(response, await confirmDrying(pool, workspaceId(response), request.params.id, outputPackages));
  });
}

export function mountShiftFlow(api: Router, pool: Pool) {
  mountCatalog(api, pool);
  mountParameters(api);
  mountShifts(api, pool);
  mountDrying(api, pool);
  api.get("/dashboard", async (_request, response) => {
    response.json(await readProductionDashboard(pool, workspaceId(response)));
  });
  api.get("/reports", async (request, response) => {
    const { date } = request.query;
    if (date !== undefined && !isBusinessDate(date)) return refuse(response, "Tanggal laporan tidak valid.");
    return response.json(await readProductionReport(pool, workspaceId(response), date));
  });
}
