import type { Router } from "express";
import type { Pool } from "pg";
import { isCatalogCode, normalizeCatalogCode } from "../shared/catalog";
import { catalogCodeProblem, materialNameProblem, stockNoteProblem } from "../shared/field-rules";
import { buildStockAdjustment, isCostIdr, isStockGrams, MAX_COST_IDR, movementKinds, type StockAdjustment, type StockMovement } from "../shared/inventory";
import { isOperationId, refuse, sendOperationResult, trimText } from "./http";
import { adjustMaterialStock, movementsQuery, readMaterials, registerMaterial, removeMaterial } from "./inventory";
import { sendPage } from "./paging";
import { operationMode, workspaceId } from "./access/sessions";

const invalidPrice = `Isi harga per kg dengan bilangan bulat 0 sampai ${MAX_COST_IDR.toLocaleString("id-ID")} rupiah.`;

/** Returns a stock change that can be stored, or the reason it is refused. */
function parseAdjustment(input: Record<string, unknown>, planning: boolean): StockAdjustment | string {
  const { id, materialCode, kind, grams, expectedGrams, note, costPerKgIdr = null } = input;
  if (!isOperationId(id) || !isCatalogCode(materialCode) || !isStockGrams(grams)) return "Pilih bahan dan isi jumlah stok dalam gram utuh.";
  const noteProblem = stockNoteProblem(kind === "correction")(note);
  if (noteProblem) return noteProblem;
  if (costPerKgIdr !== null && !isCostIdr(costPerKgIdr)) return invalidPrice;
  return buildStockAdjustment({ id, materialCode, grams, note: trimText(note), costPerKgIdr: planning ? costPerKgIdr : null }, kind, expectedGrams)
    ?? "Isi jumlah masuk lebih dari 0, atau muat ulang stok sebelum mengoreksi.";
}

export function mountInventoryRoutes(api: Router, pool: Pool) {
  api.get("/inventory/movements", async (request, response) => {
    const { kind = null } = request.query;
    if (kind !== null && !movementKinds.some((known) => known.kind === kind)) return refuse(response, "Pilih jenis mutasi yang tersedia.");
    return sendPage<StockMovement>(request, response, pool, { text: movementsQuery, values: [workspaceId(response), kind] });
  });

  api.get("/inventory/materials", async (_request, response) => {
    response.json(await readMaterials(pool, workspaceId(response)));
  });

  api.post("/inventory/materials", async (request, response) => {
    const { name, code: submittedCode, stockGrams, costPerKgIdr } = request.body ?? {};
    const problem = materialNameProblem(name) || catalogCodeProblem(submittedCode);
    if (problem) return refuse(response, problem);
    if (!isStockGrams(stockGrams)) return refuse(response, "Isi stok awal dalam gram utuh mulai dari 0.");
    const planning = operationMode(response) === "planning";
    if (planning && !isCostIdr(costPerKgIdr)) return refuse(response, invalidPrice);
    const code = normalizeCatalogCode(submittedCode);
    if (!await registerMaterial(pool, workspaceId(response),
      { code, name: trimText(name), stockGrams, costPerKgIdr: planning ? costPerKgIdr : null })) {
      return response.status(409).json({ message: "Kode bahan sudah digunakan." });
    }
    return response.status(201).json({ code });
  });

  api.delete("/inventory/materials/:code", async (request, response) => {
    sendOperationResult(response, await removeMaterial(pool, workspaceId(response), request.params.code));
  });

  api.put("/inventory/materials/:code/price", async (request, response) => {
    if (operationMode(response) !== "planning") return response.status(404).json({ message: "Halaman API tidak ditemukan." });
    const costPerKgIdr: unknown = request.body?.costPerKgIdr;
    if (!isCostIdr(costPerKgIdr)) return refuse(response, invalidPrice);
    const updated = await pool.query(
      "UPDATE materials SET cost_per_kg_idr = $3 WHERE bakery_id = $1 AND code = $2",
      [workspaceId(response), request.params.code, costPerKgIdr],
    );
    if (!updated.rowCount) return response.status(404).json({ message: "Bahan tidak ditemukan." });
    return response.json({ costPerKgIdr });
  });

  api.post("/inventory/adjustments", async (request, response) => {
    const adjustment = parseAdjustment(request.body ?? {}, operationMode(response) === "planning");
    if (typeof adjustment === "string") return refuse(response, adjustment);
    return sendOperationResult(response, await adjustMaterialStock(pool, workspaceId(response), adjustment));
  });
}
