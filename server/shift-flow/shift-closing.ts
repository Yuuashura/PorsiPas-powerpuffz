import type { Pool, PoolClient } from "pg";
import type { MaterialUse, ShiftStock, ShiftSubmission } from "../../shared/shifts";
import { prepareDrying } from "./drying";
import { withBakeryTransaction } from "../database";

type DayKey = [bakeryId: string, date: string];
type ShiftKey = [...DayKey, shiftNumber: number];
type LockedMaterial = { code: string; name: string; stockGrams: number };

async function lockMaterials(client: PoolClient, bakeryId: string) {
  const { rows } = await client.query<LockedMaterial>(
    `SELECT code, name, stock_grams AS "stockGrams" FROM materials
     WHERE bakery_id = $1 ORDER BY code FOR UPDATE`, [bakeryId],
  );
  return rows;
}

async function saveUsage(client: PoolClient, day: DayKey, materials: LockedMaterial[], usage: Map<string, number>) {
  for (const { code, stockGrams } of materials) {
    const usedGrams = usage.get(code) ?? 0;
    await client.query(
      `INSERT INTO daily_material_usage (bakery_id, business_date, material_code, before_grams, used_grams)
       VALUES ($1, $2, $3, $4, $5)`, [...day, code, stockGrams, usedGrams],
    );
    if (usedGrams > 0) {
      await client.query("UPDATE materials SET stock_grams = $3 WHERE bakery_id = $1 AND code = $2",
        [day[0], code, stockGrams - usedGrams]);
    }
  }
}

async function confirmCounts(client: PoolClient, key: ShiftKey, counts: ShiftStock[]) {
  await client.query(
    `INSERT INTO shift_stock_counts (bakery_id, business_date, shift_number, product_code, physical_units, drying_units)
     SELECT $1, $2, $3, "productCode", "physicalUnits", "dryingUnits"
     FROM jsonb_to_recordset($4::jsonb) AS c("productCode" text, "physicalUnits" integer, "dryingUnits" integer)`,
    [...key, JSON.stringify(counts)],
  );
  await prepareDrying(client, ...key, counts);
}

async function checkProducts(client: PoolClient, bakeryId: string, counts: ShiftStock[]) {
  const { rows } = await client.query<{ code: string }>(
    "SELECT code FROM products WHERE bakery_id = $1 AND kind <> 'Olahan'", [bakeryId],
  );
  const codes = new Set(counts.map(({ productCode }) => productCode));
  return codes.size === rows.length && rows.every(({ code }) => codes.has(code));
}

function validateUsage(materials: LockedMaterial[], lines: MaterialUse[]) {
  const usage = new Map(lines.map(({ materialCode, usedGrams }) => [materialCode, usedGrams]));
  if (usage.size !== materials.length || materials.some(({ code }) => !usage.has(code))) {
    return { message: "Daftar bahan berubah. Muat ulang dan isi pemakaian setiap bahan." };
  }
  const shortage = materials.find(({ code, stockGrams }) => (usage.get(code) ?? 0) > stockGrams);
  if (shortage) return { message: `Pemakaian ${shortage.name} melebihi saldo ${shortage.stockGrams} g.` };
  return { usage };
}

export function endShift(pool: Pool, bakeryId: string, date: string, shiftNumber: number, submission: ShiftSubmission) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const key: ShiftKey = [bakeryId, date, shiftNumber];
    const payload = JSON.stringify(submission);
    const { rows: [shift] } = await client.query<{ ended: boolean; revision: number; same: boolean }>(
      `SELECT ended_at IS NOT NULL AS ended, revision, end_request_id = $4 AND end_payload = $5::jsonb AS same
       FROM production_shifts WHERE bakery_id = $1 AND business_date = $2 AND shift_number = $3`,
      [...key, submission.id, payload],
    );
    if (!shift) return { status: 404, message: "Shift tidak ditemukan." };
    if (shift.ended) return shift.same ? { status: 200 } : { status: 409, message: "Shift sudah berakhir. Muat ulang untuk melihat hasilnya." };
    if (shift.revision !== submission.revision) {
      return { status: 409, message: "Ada produksi baru di shift ini. Muat ulang sebelum mengonfirmasi stok fisik." };
    }
    if (!await checkProducts(client, bakeryId, submission.counts)) {
      return { status: 409, message: "Daftar roti berubah. Muat ulang dan isi stok fisik setiap jenis." };
    }
    if (submission.ending === "closing") {
      const materials = await lockMaterials(client, bakeryId);
      const result = validateUsage(materials, submission.usage);
      if (!result.usage) return { status: 409, message: result.message };
      await saveUsage(client, [bakeryId, date], materials, result.usage);
    }
    await confirmCounts(client, key, submission.counts);
    await client.query(
      `UPDATE production_shifts SET ended_at = now(), ending = $4, end_request_id = $5, end_payload = $6
       WHERE bakery_id = $1 AND business_date = $2 AND shift_number = $3`,
      [...key, submission.ending, submission.id, payload],
    );
    if (submission.ending === "handover") {
      await client.query(
        "INSERT INTO production_shifts (bakery_id, business_date, shift_number) VALUES ($1, $2, $3)",
        [bakeryId, date, shiftNumber + 1],
      );
    }
    return { status: 200 };
  });
}
