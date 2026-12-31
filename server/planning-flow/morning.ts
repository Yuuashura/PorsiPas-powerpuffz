import type { Pool, PoolClient } from "pg";
import { fifoCostIdr, removePortions, replaySales, restorePortions, takeFifo, type BreadLot } from "../../shared/bread-stock";
import { morningCountLimits, stockoutAfterCount, unfitUnits, type DayProduct, type MorningCount } from "../../shared/operations";
import { readBreadLots, readMorningLots, readSales, saveSaleSources, storeLots } from "./bread-stock";
import { dayError, withOpenDay, type ProductDay } from "./day-transaction";
import { readCheckedProduct, readOperationDay } from "./operations";

const saved = { status: 200 };
const refuseExcess = (name: string) => dayError(400, `Jumlah layak jual ${name} melebihi stok yang disimpan.`);

/** Notes how much bread is fit and returns its lots. The oldest is the first to be unfit, the same order that closing uses for discarded bread. */
async function countFitBread(client: PoolClient, productDay: ProductDay, product: DayProduct, fitUnits: number) {
  const { bakeryId, date, code } = productDay;
  const { openingUnits } = product;
  const stored = await readMorningLots(client, productDay, openingUnits);
  await client.query(
    `UPDATE daily_product_results SET morning_units = $4, morning_waste_cost_idr = $5, morning_confirmed_at = now()
     WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
    [bakeryId, date, code, fitUnits, fifoCostIdr(stored, unfitUnits(product, fitUnits))],
  );
  return removePortions(stored, takeFifo(stored, openingUnits - fitUnits));
}

export function confirmMorning(pool: Pool, bakeryId: string, date: string, counts: MorningCount[]) {
  return withOpenDay(pool, bakeryId, date, async (client) => {
    const day = await readOperationDay(client, bakeryId, date);
    const unitsByCode = new Map(counts.map(({ productCode, units }) => [productCode, units]));
    if (!day || unitsByCode.size !== counts.length || day.products.length !== counts.length
      || day.products.some(({ code }) => !unitsByCode.has(code))) {
      return dayError(409, "Daftar produk berubah. Muat ulang halaman, lalu periksa setiap produk.");
    }

    const changed = day.products.find(({ code, morningConfirmed, morningUnits }) =>
      morningConfirmed && unitsByCode.get(code) !== morningUnits);
    if (changed) return dayError(409, `Stok pagi ${changed.name} sudah dikonfirmasi. Muat ulang data.`);
    const tooMany = day.products.find(({ code, openingUnits }) => (unitsByCode.get(code) ?? 0) > openingUnits);
    if (tooMany) return refuseExcess(tooMany.name);

    for (const product of day.products.filter(({ morningConfirmed }) => !morningConfirmed)) {
      const productDay = { bakeryId, date, code: product.code };
      await storeLots(client, productDay, await countFitBread(client, productDay, product, unitsByCode.get(product.code) ?? 0));
    }
    return saved;
  });
}

type Correction = { units: number; expectedUnits: number };

function refuseCorrection(product: DayProduct, { units, expectedUnits }: Correction) {
  const { name, morningUnits } = product;
  const { min, max } = morningCountLimits(product);
  if (morningUnits !== expectedUnits) return dayError(409, "Hitungan berubah sejak formulir dibuka. Muat ulang data sebelum mengubahnya.");
  if (units > max) return refuseExcess(name);
  if (units < min) return dayError(409, `${name} sudah terjual lebih banyak dari itu. Isi minimal ${min} roti.`);
}

/** Starts again from what was stored, and lets the sales of the day take their bread anew. */
async function recountStock(client: PoolClient, productDay: ProductDay, { product, lots, units }: { product: DayProduct; lots: BreadLot[]; units: number }) {
  const sales = (await readSales(client, productDay)).reverse();
  const fit = await countFitBread(client, productDay, product, units);
  const baked = sales.reduce((restored, { portions }) => restorePortions(restored, portions), lots)
    .filter(({ id }) => !fit.some((lot) => lot.id === id));
  const { left, moved } = replaySales([...fit, ...baked], sales);
  await storeLots(client, productDay, left);
  for (const { id, portions } of moved) await saveSaleSources(client, productDay, id, portions);
}

async function updateStockout(client: PoolClient, { bakeryId, date, code }: ProductDay, soldOut: boolean) {
  await client.query(
    `UPDATE daily_product_results
     SET stockout_at = CASE WHEN $4 THEN COALESCE(stockout_at, clock_timestamp()) END, unmet_units = NULL
     WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
    [bakeryId, date, code, soldOut],
  );
}

/** Corrects the count of one bread while its day is open, as if it had been right from the start. */
export function correctMorning(pool: Pool, productDay: ProductDay, correction: Correction) {
  const { bakeryId, date, code } = productDay;
  const { units } = correction;
  return withOpenDay(pool, bakeryId, date, async (client) => {
    const product = await readCheckedProduct(client, productDay, "mengubah hitungannya");
    if ("status" in product) return product;
    if (product.morningUnits === units) return saved;
    const refusal = refuseCorrection(product, correction);
    if (refusal) return refusal;
    const lots = await readBreadLots(client, bakeryId, date, code);
    if (lots.some(({ source, originDate }) => source === "legacy" && originDate === date)) {
      return dayError(409, "Stok hari ini dicatat sebelum asal roti disimpan, jadi hitungannya tidak bisa diubah.");
    }

    await recountStock(client, productDay, { product, lots, units });
    const stockout = stockoutAfterCount(product, units);
    if (stockout !== "kept") await updateStockout(client, productDay, stockout === "noted");
    return saved;
  });
}
