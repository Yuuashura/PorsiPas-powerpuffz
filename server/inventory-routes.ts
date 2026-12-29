import type { Router } from "express";
import type { Pool } from "pg";
import { isCatalogCode, normalizeCatalogCode } from "../shared/catalog";
import { catalogCodeProblem, materialNameProblem, stockNoteProblem } from "../shared/field-rules";
import { buildStockAdjustment, isCostIdr, isStockGrams, MAX_COST_IDR, type StockMovement } from "../shared/inventory";
import { isOperationId, refuse, sendOperationResult, trimText } from "./http";
import { adjustMaterialStock, movementsQuery, readMaterials, registerMaterial } from "./inventory";
import { sendPage } from "./paging";
import { operationMode, workspaceId } from "./access/sessions";

const invalidPrice = `Isi harga per kg dengan bilangan bulat 0 sampai ${MAX_COST_IDR.toLocaleString("id-ID")} rupiah.`;

export function mountInventoryRoutes(api: Router, pool: Pool) {
  api.get("/inventory/movements", async (request, response) => {
    await sendPage<StockMovement>(request, response, pool, movementsQuery, [workspaceId(response)]);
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
    const { id, materialCode, kind, grams, expectedGrams, note } = request.body ?? {};
    if (!isOperationId(id) || !isCatalogCode(materialCode) || !isStockGrams(grams)) {
      return refuse(response, "Pilih bahan dan isi jumlah stok dalam gram utuh.");
    }
    const noteProblem = stockNoteProblem(kind === "correction")(note);
    if (noteProblem) return refuse(response, noteProblem);
    const adjustment = buildStockAdjustment({ id, materialCode, grams, note: trimText(note) }, kind, expectedGrams);
    if (!adjustment) return refuse(response, "Isi jumlah masuk lebih dari 0, atau muat ulang stok sebelum mengoreksi.");
    return sendOperationResult(response, await adjustMaterialStock(pool, workspaceId(response), adjustment));
  });
}
