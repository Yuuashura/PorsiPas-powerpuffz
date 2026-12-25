import type { Router } from "express";
import type { Pool } from "pg";
import { catalogCode } from "../shared/catalog";
import { isRecordedUnitCount } from "../shared/shifts";
import { isBusinessDate, isOperationId, sendOperationResult } from "./http";
import { endShift } from "./shift-closing";
import { isShiftNumberParameter, parseShiftSubmission } from "./shift-input";
import { readProductionDashboard, recordProduction, startProductionDay } from "./shifts";
import { workspaceId } from "./workspace";

export function mountShiftRoutes(api: Router, pool: Pool) {
  api.param("date", (_request, response, next, businessDate: string) => {
    if (!isBusinessDate(businessDate)) return response.status(400).json({ message: "Tanggal operasional tidak valid." });
    next();
  });

  api.param("shift", (_request, response, next, shiftNumber: string) => {
    if (!isShiftNumberParameter(shiftNumber)) return response.status(400).json({ message: "Nomor shift tidak valid." });
    next();
  });

  api.get("/dashboard", async (_request, response) => {
    response.json(await readProductionDashboard(pool, workspaceId(response)));
  });

  api.post("/shifts/start", async (_request, response) =>
    sendOperationResult(response, await startProductionDay(pool, workspaceId(response))));

  api.post("/shifts/:date/:shift/production", async (request, response) => {
    const { id, productCode, producedUnits } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !catalogCode.test(productCode)
      || !isRecordedUnitCount(producedUnits) || producedUnits === 0) {
      return response.status(400).json({ message: "Pilih jenis roti dan isi jumlah yang selesai dibuat." });
    }
    const { date: businessDate, shift } = request.params;
    return sendOperationResult(response, await recordProduction(pool, workspaceId(response), businessDate, Number(shift), {
      id, productCode, producedUnits,
    }));
  });

  api.post("/shifts/:date/:shift/end", async (request, response) => {
    const submission = parseShiftSubmission(request.body ?? {});
    if (!submission) return response.status(400).json({ message: "Periksa hitungan stok, jumlah yang diolah, dan pemakaian bahan." });
    const { date: businessDate, shift } = request.params;
    return sendOperationResult(response, await endShift(pool, workspaceId(response), businessDate, Number(shift), submission));
  });
}
