import { normalizeCatalogCode } from "../../shared/catalog";
import {
  amount, compare, describeNew, describeRemoved, readNames, readProduct, readShopProfile, rupiah, type Describe,
} from "./snapshots";

/** Writes that both bakery modes share. */
export const shopChanges: Record<string, Describe> = {
  "PUT /profile": async (context) => {
    const before = await readShopProfile(context);
    return async () => {
      const changes = compare(before, await readShopProfile(context));
      return changes.length ? { summary: "Mengubah profil toko", changes } : null;
    };
  },
  "POST /catalog": (context) => async () => {
    const product = await readProduct(context, normalizeCatalogCode(context.body.code));
    return product ? { summary: `Menambah produk ${product.name}`, changes: describeNew(product.details) } : null;
  },
  "PUT /catalog/:code": async (context) => {
    const before = await readProduct(context, context.params.code);
    return async () => {
      const after = await readProduct(context, context.params.code);
      if (!before || !after) return null;
      const changes = compare(before.details, after.details);
      if (before.photo !== after.photo) changes.push({ label: "Foto", after: "Foto baru" });
      return changes.length ? { summary: `Mengubah produk ${before.name}`, changes } : null;
    };
  },
  "DELETE /catalog/:code": async (context) => {
    const product = await readProduct(context, context.params.code);
    return () => product ? { summary: `Menghapus produk ${product.name}`, changes: describeRemoved(product.details) } : null;
  },
  "POST /inventory/materials": ({ body }) => () => ({
    summary: `Menambah bahan ${String(body.name).trim()}`,
    changes: [
      { label: "Stok awal", after: amount(body.stockGrams, "g") },
      ...body.costPerKgIdr == null ? [] : [{ label: "Harga per kg", after: rupiah(body.costPerKgIdr) }],
    ],
  }),
  "DELETE /inventory/materials/:code": async ({ pool, bakeryId, params }) => {
    const { rows: [material] } = await pool.query<{ name: string; grams: number; price: number | null }>(
      "SELECT name, stock_grams AS grams, cost_per_kg_idr AS price FROM materials WHERE bakery_id = $1 AND code = $2", [bakeryId, params.code]);
    return () => material ? {
      summary: `Menghapus bahan ${material.name}`,
      changes: describeRemoved({ Stok: amount(material.grams, "g"), "Harga per kg": material.price === null ? null : rupiah(material.price) }),
    } : null;
  },
  "PUT /inventory/materials/:code/price": async (context) => {
    const { pool, bakeryId, params, body } = context;
    const { rows: [old] } = await pool.query<{ name: string; price: number | null }>(
      "SELECT name, cost_per_kg_idr AS price FROM materials WHERE bakery_id = $1 AND code = $2", [bakeryId, params.code]);
    return () => !old || old.price === body.costPerKgIdr ? null : {
      summary: `Mengubah harga ${old.name}`,
      changes: [{ label: "Harga per kg", before: old.price === null ? "Kosong" : rupiah(old.price), after: rupiah(body.costPerKgIdr) }],
    };
  },
  "POST /inventory/adjustments": (context) => async () => {
    const { pool, bakeryId, body } = context;
    const operationId = String(body.id);
    const name = await readNames(context, "materials");
    const { rows: [stock] } = await pool.query<{ before: number; after: number; note: string; price: number | null }>(
      "SELECT before_grams AS before, after_grams AS after, note, cost_per_kg_idr AS price FROM material_stock_adjustments WHERE bakery_id = $1 AND id = $2",
      [bakeryId, operationId]);
    return {
      operationId, summary: `${body.kind === "receipt" ? "Mencatat bahan masuk" : "Mengoreksi stok"} ${name(body.materialCode)}`,
      changes: [
        { label: "Stok", before: amount(stock.before, "g"), after: amount(stock.after, "g") },
        ...stock.price === null ? [] : [{ label: "Harga per kg", after: rupiah(stock.price) }],
        ...stock.note ? [{ label: "Catatan", after: stock.note }] : [],
      ],
    };
  },
  // A batch gets its result once, so its id is all the id this needs.
  "POST /drying/:id/confirm": async ({ pool, bakeryId, params, body }) => {
    const { rows: [batch] } = await pool.query<{ name: string; unit: string | null }>(
      `SELECT p.name, p.stock_unit AS unit FROM drying_batches d JOIN products p ON (p.bakery_id, p.code) = (d.bakery_id, d.product_code)
       WHERE d.bakery_id = $1 AND d.id = $2`, [bakeryId, params.id]);
    return () => batch ? {
      operationId: params.id, summary: `Mengonfirmasi hasil olahan ${batch.name}`,
      changes: [{ label: "Hasil", after: amount(body.outputUnits ?? body.outputPackages, batch.unit ?? "bungkus") }],
    } : null;
  },
};
