import type { Router } from "express";
import type { Pool } from "pg";
import type { Product } from "../../shared/contracts";
import { workspaceId } from "../access/sessions";
import { parseProductIdentity, productFields } from "../catalog";
import { refuse } from "../http";

export function mountCatalog(api: Router, pool: Pool) {
  api.get("/catalog", async (_request, response) => {
    const { rows } = await pool.query<Product>(
      `SELECT ${productFields} FROM products p WHERE p.bakery_id = $1 ORDER BY p.photo_index NULLS LAST, p.name, p.code`,
      [workspaceId(response)],
    );
    response.json({ products: rows });
  });
  api.post("/catalog", async (request, response) => {
    const product = parseProductIdentity(request.body ?? {});
    if (typeof product === "string") return refuse(response, product);
    if (product.kind === "Olahan") return refuse(response, "Pilih jenis roti Manis atau Gurih.");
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
    const product = parseProductIdentity(request.body ?? {}, request.params.code);
    if (typeof product === "string") return refuse(response, product);
    const { code, name, variety, kind, photoData } = product;
    const saved = await pool.query(
      `UPDATE products SET name = $3, kind = $4, variety = $5, photo_data = COALESCE($6, photo_data)
       WHERE bakery_id = $1 AND code = $2 AND (kind = 'Olahan') = ($4 = 'Olahan')`,
      [workspaceId(response), code, name, kind, variety, photoData ?? null],
    );
    if (!saved.rowCount) return response.status(404).json({ message: "Produk tidak ditemukan atau jenis olahan tidak cocok." });
    return response.json({ code });
  });
}
