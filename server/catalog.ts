import { MAX_PHOTO_BYTES, normalizeCatalogCode, productKinds, type ProductInput } from "../shared/catalog";
import { catalogCodeProblem, productCodeProblem, productNameProblem, varietyProblem } from "../shared/field-rules";
import type { Router } from "express";
import type { Pool } from "pg";
import { workspaceId } from "./session-context";
import { trimText } from "./http";

/** Lists carry the address of a photo. The version in it changes with the photo, so a browser downloads each photo once. */
export const photoUrl = "'/api/photos/' || p.code || '?v=' || md5(p.photo_data)";
export const productFields = `p.code, p.name, p.kind, p.variety, p.photo_index AS "photoIndex", ${photoUrl} AS "photoUrl"`;

export function mountProductPhotos(api: Router, pool: Pool) {
  api.get("/photos/:code", async (request, response) => {
    const { rows: [product] } = await pool.query<{ photo: string | null }>(
      "SELECT photo_data AS photo FROM products WHERE bakery_id = $1 AND code = $2", [workspaceId(response), request.params.code]);
    if (!product?.photo) return response.status(404).json({ message: "Foto tidak ditemukan." });
    const [header, content] = product.photo.split(";base64,");
    return response.set("Cache-Control", "private, max-age=31536000, immutable")
      .type(header.replace("data:", "")).send(Buffer.from(content, "base64"));
  });
}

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
