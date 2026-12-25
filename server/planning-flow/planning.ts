import type { Pool } from "pg";
import { canEditPlan, maxDraftTrays, summarizePlan, type DraftSelection } from "../../shared/planning";
import { dayError, withLockedDay } from "./day-transaction";
import { readProduction } from "./production-stages";

export function saveProductionDraft(
  pool: Pool, bakeryId: string, date: string, selections: DraftSelection[], acknowledgeShortage: boolean,
) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayError(409, "Hari sudah ditutup.");
    await client.query("SELECT code FROM materials WHERE bakery_id = $1 ORDER BY code FOR UPDATE", [bakeryId]);
    const day = await readProduction(client, bakeryId, date);
    if (!day) return dayError(404, "Produk hari ini belum tersedia.");

    const products = new Map(day.products.map((product) => [product.code, product]));
    const selection = Object.fromEntries(selections.map(({ productCode, trays }) => [productCode, trays]));
    if (selections.length !== Object.keys(selection).length) return dayError(400, "Setiap produk hanya dapat dipilih sekali.");
    for (const { productCode, trays, previousTrays, usedTrays } of selections) {
      const product = products.get(productCode);
      if (!product) return dayError(404, "Produk rencana tidak ditemukan.");
      if (!canEditPlan(product)) return dayError(409, `Rencana ${product.name} tidak dapat diubah. Muat ulang data.`);
      const current = product.plan?.plannedTrays ?? null;
      if ((product.plan?.usedTrays ?? 0) !== usedTrays || (current !== previousTrays && current !== usedTrays + trays)) {
        return dayError(409, "Rencana atau hasil produksi berubah. Muat ulang data sebelum menyimpan.");
      }
      if (trays > maxDraftTrays(product)) return dayError(400, `Tambahan loyang ${product.name} melebihi batas rencana.`);
    }

    const summary = summarizePlan(day, selection);
    if (summary.capacityExceeded) return dayError(409, "Jumlah loyang melebihi kapasitas oven harian.");
    const shortages = summary.materials.filter(({ shortageGrams }) => shortageGrams > 0);
    if ((shortages.length || summary.missingRecipe.length) && !acknowledgeShortage) {
      return dayError(409, "Bahan kurang atau resep belum lengkap. Periksa bahan lalu konfirmasi penyimpanan draf.");
    }

    for (const { productCode, trays, usedTrays } of selections) {
      const product = products.get(productCode);
      if (!product || (!product.plan && trays === 0)) continue;
      await client.query(
        `INSERT INTO production_plan (bakery_id, business_date, product_code, morning_units, planned_trays, units_per_tray)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (bakery_id, business_date, product_code)
         DO UPDATE SET morning_units = EXCLUDED.morning_units, planned_trays = EXCLUDED.planned_trays,
           units_per_tray = COALESCE(production_plan.units_per_tray, EXCLUDED.units_per_tray)`,
        [bakeryId, date, productCode, product.morningUnits, usedTrays + trays, product.unitsPerTray],
      );
    }
    return { status: 200 };
  });
}
