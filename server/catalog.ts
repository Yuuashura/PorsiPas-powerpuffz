import type { Router } from "express";
import type { Pool } from "pg";
import { catalogCode, MAX_PHOTO_BYTES, productKinds, type ProductInput } from "../shared/catalog";
import type { Product } from "../shared/contracts";
import { isStockGrams } from "../shared/inventory";
import { workspaceId } from "./workspace";

export const productFields = `p.code, p.name, p.kind, p.variety,
  p.photo_index AS "photoIndex", p.photo_data AS "photoData"`;

function validPhoto(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 705_000) return false;
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_PHOTO_BYTES) return false;
  return match[1] === "png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : bytes.subarray(0, 3).toString("hex") === "ffd8ff";
}

function parseProduct(input: Partial<ProductInput>, routeCode?: string): ProductInput | null {
  const { photoData } = input;
  const kind = productKinds.find((value) => value === input.kind);
  const code = routeCode ?? (typeof input.code === "string" ? input.code.trim().toUpperCase() : "");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const variety = typeof input.variety === "string" ? input.variety.trim() : "";
  if (!catalogCode.test(code) || !name || name.length > 80 || variety.length > 100
    || !kind || (!routeCode && kind === "Olahan") || (photoData !== undefined && !validPhoto(photoData))) return null;
  return { code, name, variety, kind, photoData };
}

export function mountCatalog(api: Router, pool: Pool) {
  api.get("/catalog", async (_request, response) => {
    const { rows } = await pool.query<Product>(
      `SELECT ${productFields} FROM products p WHERE p.bakery_id = $1 ORDER BY p.photo_index NULLS LAST, p.name, p.code`,
      [workspaceId(response)],
    );
    response.json({ products: rows });
  });
  api.post("/catalog", async (request, response) => {
    const product = parseProduct(request.body ?? {});
    if (!product) return response.status(400).json({ message: "Periksa kode, nama, jenis, dan foto produk." });
    const { code, name, variety, kind, photoData } = product;
    const saved = await pool.query(
      `INSERT INTO products (bakery_id, code, name, kind, variety, photo_data)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [workspaceId(response), code, name, kind, variety, photoData ?? null],
    );
    if (!saved.rowCount) return response.status(409).json({ message: "Kode produk sudah digunakan." });
    return response.status(201).json({ code });
  });
  api.put("/catalog/:code", async (request, response) => {
    const product = parseProduct(request.body ?? {}, request.params.code);
    if (!product) return response.status(400).json({ message: "Periksa nama, jenis, dan foto produk." });
    const { code, name, variety, kind, photoData } = product;
    const saved = await pool.query(
      `UPDATE products SET name = $3, kind = $4, variety = $5, photo_data = COALESCE($6, photo_data)
       WHERE bakery_id = $1 AND code = $2 AND (kind = 'Olahan') = ($4 = 'Olahan')`,
      [workspaceId(response), code, name, kind, variety, photoData ?? null],
    );
    if (!saved.rowCount) return response.status(404).json({ message: "Produk tidak ditemukan atau jenis olahan tidak cocok." });
    return response.json({ code });
  });
  api.post("/inventory/materials", async (request, response) => {
    const { name: submittedName, code: submittedCode, stockGrams } = request.body ?? {};
    const name = typeof submittedName === "string" ? submittedName.trim() : "";
    const code = typeof submittedCode === "string" ? submittedCode.trim().toUpperCase() : "";
    if (!catalogCode.test(code) || !name || name.length > 80 || !isStockGrams(stockGrams)) {
      return response.status(400).json({ message: "Isi kode, nama, dan stok awal dalam gram utuh." });
    }
    const saved = await pool.query(
      `INSERT INTO materials (bakery_id, code, name, stock_grams)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, [workspaceId(response), code, name, stockGrams],
    );
    if (!saved.rowCount) return response.status(409).json({ message: "Kode bahan sudah digunakan." });
    return response.status(201).json({ code });
  });
}
