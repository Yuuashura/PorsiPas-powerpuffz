import type { Router } from "express";
import type { Pool } from "pg";
import { MAX_PHOTO_BYTES, normalizeCatalogCode, productKinds, type ProductInput } from "../shared/catalog";
import type { Product } from "../shared/contracts";
import { catalogCodeProblem, productCodeProblem, productNameProblem, varietyProblem } from "../shared/field-rules";
import { refuse, trimText } from "./http";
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

/** Returns the identity fields that can be stored, or the reason they are refused. */
export function parseProductIdentity(input: Partial<ProductInput>, routeCode?: string): ProductInput | string {
  const { name, variety, photoData } = input;
  const code = routeCode ?? normalizeCatalogCode(input.code);
  const codeProblem = routeCode === undefined ? productCodeProblem(code) : catalogCodeProblem(code);
  const problem = codeProblem || productNameProblem(name) || varietyProblem(variety);
  if (problem) return problem;
  const kind = productKinds.find((value) => value === input.kind);
  if (!kind) return "Pilih jenis produk.";
  if (photoData !== undefined && !validPhoto(photoData)) return "Pilih foto JPG atau PNG yang lebih kecil.";
  return { code, name: trimText(name), variety: trimText(variety), kind, photoData };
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
