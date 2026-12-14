import type { Router } from "express";
import type { Pool } from "pg";
import { catalogCode, normalizeCatalogCode } from "../shared/catalog";
import { isStockGrams, MAX_STOCK_NOTE_LENGTH, type StockAdjustment } from "../shared/inventory";
import { isOperationId, sendOperationResult } from "./http";
import { adjustMaterialStock, readInventory, readMaterials, registerMaterial } from "./inventory";
import { workspaceId } from "./workspace";

export function mountInventoryRoutes(api: Router, pool: Pool) {
  api.get("/inventory", async (_request, response) => {
    response.json(await readInventory(pool, workspaceId(response)));
  });

  api.get("/inventory/materials", async (_request, response) => {
    response.json(await readMaterials(pool, workspaceId(response)));
  });

  api.post("/inventory/materials", async (request, response) => {
    const { name: submittedName, code: submittedCode, stockGrams } = request.body ?? {};
    const name = typeof submittedName === "string" ? submittedName.trim() : "";
    const code = normalizeCatalogCode(submittedCode);
    if (!catalogCode.test(code) || !name || name.length > 80 || !isStockGrams(stockGrams)) {
      return response.status(400).json({ message: "Isi kode, nama, dan stok awal dalam gram utuh." });
    }
    if (!await registerMaterial(pool, workspaceId(response), { code, name, stockGrams })) {
      return response.status(409).json({ message: "Kode bahan sudah digunakan." });
    }
    return response.status(201).json({ code });
  });

  api.post("/inventory/adjustments", async (request, response) => {
    const { id, materialCode, kind, grams, expectedGrams, note: submittedNote } = request.body ?? {};
    if (!isOperationId(id) || typeof materialCode !== "string" || !catalogCode.test(materialCode) || !isStockGrams(grams)
      || (submittedNote !== undefined && typeof submittedNote !== "string")) {
      return response.status(400).json({ message: "Pilih bahan dan isi jumlah stok dalam gram utuh." });
    }
    const note = typeof submittedNote === "string" ? submittedNote.trim() : "";
    const adjustmentFields = { id, materialCode, grams, note };
    let adjustment: StockAdjustment;
    if (kind === "receipt" && grams > 0 && note.length <= MAX_STOCK_NOTE_LENGTH) {
      adjustment = { ...adjustmentFields, kind };
    } else if (kind === "correction" && isStockGrams(expectedGrams) && note && note.length <= MAX_STOCK_NOTE_LENGTH) {
      adjustment = { ...adjustmentFields, kind, expectedGrams };
    } else {
      return response.status(400).json({ message: "Isi jumlah masuk lebih dari 0 atau sertakan alasan untuk koreksi stok." });
    }
    return sendOperationResult(response, await adjustMaterialStock(pool, workspaceId(response), adjustment));
  });
}
