import { closingActions, type ClosingSelection } from "../../shared/closing";
import type { MorningCount } from "../../shared/operations";
import { amount, compare, longDate, onDate, readNames, readPlannedTrays, type Describe, type WriteContext } from "./snapshots";

const inOrder = (operationId: unknown) => ({ operationId: String(operationId) });

/** Most writes concern one product, so they share the name and the operating date. */
function aboutProduct(verb: string, label: string, describe: (body: WriteContext["body"]) => string): Describe {
  return (context) => async () => {
    const name = await readNames(context, "products");
    const { body, params } = context;
    return {
      ...body.id === undefined ? {} : inOrder(body.id),
      summary: `${verb} ${name(body.productCode)}`, changes: [{ label, after: describe(body) }, onDate(params.date)],
    };
  };
}

async function readSale({ pool, bakeryId, params }: WriteContext) {
  const { rows: [sale] } = await pool.query<{ name: string; units: number }>(
    `SELECT p.name, s.units FROM sale_entries s JOIN products p ON (p.bakery_id, p.code) = (s.bakery_id, s.product_code)
     WHERE s.bakery_id = $1 AND s.id::text = $2 AND s.cancelled_at IS NULL`, [bakeryId, params.id.toLowerCase()]);
  return sale as typeof sale | undefined;
}

export const planningChanges: Record<string, Describe> = {
  "POST /operation-days/:date/morning": (context) => async () => {
    const name = await readNames(context, "products");
    const counts = context.body.counts as MorningCount[];
    return {
      summary: "Memeriksa stok pagi",
      changes: [...counts.map(({ productCode, units }) => ({ label: name(productCode), after: amount(units, "roti layak jual") })), onDate(context.params.date)],
    };
  },
  "POST /operation-days/:date/history": aboutProduct("Memasukkan riwayat penjualan", "Jumlah", ({ history }) => amount((history as unknown[]).length, "hari")),
  "POST /operation-days/:date/forecast": aboutProduct("Mengisi perkiraan", "Perkiraan", ({ units }) => amount(units, "roti")),
  "POST /operation-days/:date/production-draft": async (context) => {
    const before = await readPlannedTrays(context);
    return async () => {
      const changes = compare(before, await readPlannedTrays(context));
      return changes.length ? { summary: "Menyimpan rencana produksi", changes: [...changes, onDate(context.params.date)] } : null;
    };
  },
  "POST /operation-days/:date/production-close": aboutProduct("Menutup rencana", "Status", () => "Ditutup"),
  "POST /operation-days/:date/production-stage": aboutProduct("Mencatat hasil produksi", "Hasil",
    ({ units, trays }) => `${amount(units, "roti")} dari ${amount(trays, "loyang")}`),
  "POST /operation-days/:date/sales": aboutProduct("Mencatat penjualan", "Terjual", ({ units }) => amount(units, "roti")),
  "DELETE /operation-days/:date/sales/:id": async (context) => {
    const sale = await readSale(context);
    return () => sale ? {
      summary: `Menghapus penjualan ${sale.name}`, changes: [{ label: "Terjual", before: amount(sale.units, "roti"), after: "Dihapus" }, onDate(context.params.date)],
    } : null;
  },
  "PUT /operation-days/:date/sale-sources/:code/:id": async (context) => {
    const sale = await readSale(context);
    return () => sale ? { summary: `Mengoreksi asal stok penjualan ${sale.name}`, changes: [onDate(context.params.date)] } : null;
  },
  "POST /operation-days/:date/stockout": aboutProduct("Mencatat stok habis", "Permintaan yang tidak terpenuhi",
    ({ unmetUnits }) => unmetUnits === null ? "Tidak diketahui" : amount(unmetUnits, "roti")),
  "POST /closing/:date": async (context) => {
    const { pool, bakeryId, params, body } = context;
    const { rowCount: alreadyClosed } = await pool.query(
      "SELECT 1 FROM production_days WHERE bakery_id = $1 AND business_date::text = $2 AND closed_at IS NOT NULL", [bakeryId, params.date]);
    return async () => {
      if (alreadyClosed) return null;
      const name = await readNames(context, "products");
      const sorted = (body.selections as ClosingSelection[]).map(({ productCode, allocation }) => ({
        label: name(productCode),
        after: closingActions.filter(({ key }) => allocation[key]).map(({ key, label }) => `${label} ${allocation[key]}`).join(", ") || "Tidak ada sisa",
      }));
      return { summary: "Menutup hari", changes: [...sorted, onDate(params.date)] };
    };
  },
  "POST /operation-days/:date/next": ({ pool, bakeryId, params }) => async () => {
    const { rows: [day] } = await pool.query<{ date: string }>("SELECT max(business_date)::text AS date FROM production_days WHERE bakery_id = $1", [bakeryId]);
    return { summary: "Memulai hari berikutnya", changes: [{ label: "Tanggal operasional", before: longDate(params.date), after: longDate(day.date) }] };
  },
  "POST /drying/exits": (context) => async () => {
    const name = await readNames(context, "products");
    const { id, productCode, units, kind } = context.body;
    return {
      ...inOrder(id), summary: `Mencatat ${name(productCode)} keluar`,
      changes: [{ label: kind === "sale" ? "Terjual" : "Keluar untuk tujuan lain", after: amount(units, "satuan") }],
    };
  },
};
