import express from "express";
import type { Pool } from "pg";
import { isRecordedUnitCount } from "../shared/shifts";
import { mountAccounts } from "./accounts";
import { mountCatalog } from "./catalog";
import { confirmDrying, readDrying } from "./drying";
import { handleApiError, isBusinessDate, sendOperationResult } from "./http";
import { mountInventoryRoutes } from "./inventory-routes";
import { mountPlanningFlow } from "./planning-flow/routes";
import { readProductionReport } from "./reports";
import { mountShiftRoutes } from "./shift-routes";
import { mountBakeryProfile, mountSessions, operationMode, requireBakery, workspaceId } from "./workspace";

export function createApi(pool: Pool) {
  const api = express.Router();
  api.use("/catalog", express.json({ limit: "800kb" }));
  api.use(express.json({ limit: "64kb" }));
  mountSessions(api, pool);
  mountAccounts(api, pool);
  api.use(requireBakery);
  mountBakeryProfile(api, pool);
  mountInventoryRoutes(api, pool);

  const planning = express.Router();
  mountPlanningFlow(planning, pool);
  planning.use((_request, response) => response.status(404).json({ message: "Halaman API tidak ditemukan." }));
  api.use((request, response, next) => {
    if (operationMode(response) === "planning") return planning(request, response, next);
    next();
  });
  mountCatalog(api, pool);
  mountShiftRoutes(api, pool);

  api.get("/drying", async (_request, response) => {
    response.json(await readDrying(pool, workspaceId(response)));
  });

  api.post("/drying/:id/confirm", async (request, response) => {
    const { id: batchId } = request.params;
    const outputPackages: unknown = request.body?.outputPackages;
    if (!isRecordedUnitCount(outputPackages)) return response.status(400).json({ message: "Isi hasil roti kering dalam bungkus utuh." });
    return sendOperationResult(response, await confirmDrying(pool, workspaceId(response), batchId, outputPackages));
  });

  api.get("/reports", async (request, response) => {
    const { date } = request.query;
    if (date !== undefined && !isBusinessDate(date)) return response.status(400).json({ message: "Tanggal laporan tidak valid." });
    return response.json(await readProductionReport(pool, workspaceId(response), date));
  });

  api.use((_request, response) => {
    response.status(404).json({ message: "Halaman API tidak ditemukan." });
  });
  api.use(handleApiError);
  return api;
}
