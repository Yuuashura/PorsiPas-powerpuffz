import type { Pool, PoolClient } from "pg";
import { canEditPlan, maxDraftTrays, productionNeed, summarizePlan, type DraftSelection } from "../../shared/planning";
import type { ProductionProduct } from "../../shared/production";
import { dayError, withLockedDay } from "./day-transaction";
import { readProduction } from "./production-stages";

function isCurrentDraft(product: ProductionProduct, { previousTrays, usedTrays, trays }: DraftSelection) {
  const current = product.plan?.plannedTrays ?? null;
  if ((product.plan?.usedTrays ?? 0) !== usedTrays) return false;
  return current === previousTrays || current === usedTrays + trays;
}

function validateSelections(products: Map<string, ProductionProduct>, selections: DraftSelection[]) {
  for (const selection of selections) {
    const { productCode, trays } = selection;
    const product = products.get(productCode);
    if (!product) return dayError(404, "Produk rencana tidak ditemukan.");
    if (!canEditPlan(product)) return dayError(409, `Rencana ${product.name} tidak dapat diubah. Muat ulang data.`);
    if (!isCurrentDraft(product, selection)) {
      return dayError(409, "Rencana atau hasil produksi berubah. Muat ulang data sebelum menyimpan.");
    }
    if (trays > maxDraftTrays(product)) return dayError(400, `Tambahan loyang ${product.name} melebihi batas rencana.`);
  }
}

async function writeSelections(
  client: PoolClient, bakeryId: string, date: string, products: Map<string, ProductionProduct>, selections: DraftSelection[],
) {
  for (const { productCode, trays, usedTrays } of selections) {
    const product = products.get(productCode);
    // 0 trays against a real need is a decision to keep. Without a need there is nothing to decide yet.
    if (!product || (!product.plan && trays === 0 && !productionNeed(product))) continue;
    const plannedTrays = usedTrays + trays;
    await client.query(
      `INSERT INTO production_plan (bakery_id, business_date, product_code, morning_units, planned_trays, units_per_tray)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (bakery_id, business_date, product_code)
       DO UPDATE SET morning_units = EXCLUDED.morning_units, planned_trays = EXCLUDED.planned_trays,
         units_per_tray = CASE WHEN EXCLUDED.planned_trays > 0
           THEN COALESCE(production_plan.units_per_tray, EXCLUDED.units_per_tray) END`,
      // A plan of 0 trays has no batch size to preserve, so a corrected yield still applies when trays are added.
      [bakeryId, date, productCode, product.morningUnits, plannedTrays, plannedTrays > 0 ? product.unitsPerTray : null],
    );
  }
}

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
    const failure = validateSelections(products, selections);
    if (failure) return failure;

    const summary = summarizePlan(day, selection);
    if (summary.capacityExceeded) return dayError(409, "Jumlah loyang melebihi kapasitas oven harian.");
    if (summary.hasShortage && !acknowledgeShortage) {
      return dayError(409, "Bahan kurang atau resep belum lengkap. Periksa bahan lalu konfirmasi penyimpanan draf.");
    }

    await writeSelections(client, bakeryId, date, products, selections);
    return { status: 200 };
  });
}
