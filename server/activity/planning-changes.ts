import { closingActions, type ClosingSelection } from "../../shared/closing";
import type { MorningCount } from "../../shared/operations";
import { amount, compare, longDate, onDate, readNames, readPlannedTrays, type Describe, type WriteContext } from "./snapshots";

const inOrder = (operationId: unknown) => ({ operationId: String(operationId) });

/** Most writes concern one product, so they share the name and the operating date. */
function aboutProduct(
  verb: string, label: string, describe: (body: WriteContext["body"]) => string, readId: (context: WriteContext) => unknown = ({ body }) => body.id,
): Describe {
  return (context) => async () => {
    const name = await readNames(context, "products");
    const { body, params } = context;
    const id = await readId(context);
    return {
      ...id === undefined ? {} : inOrder(id),
      summary: `${verb} ${name(body.productCode)}`, changes: [{ label, after: describe(body) }, onDate(params.date)],
    };
  };
}

/** A repeated request finds the plan already closed and keeps its time, so product and time name one closing. */
async function readPlanClosing({ pool, bakeryId, params, body }: WriteContext) {
  const { rows } = await pool.query<{ id: string }>(
    "SELECT product_code || ' ' || closed_at AS id FROM production_plan WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3",
    [bakeryId, params.date, body.productCode]);
  return rows.at(0)?.id;
}

async function readSale({ pool, bakeryId, params }: WriteContext) {
  const { rows: [sale] } = await pool.query<{ name: string; units: number }>(
    `SELECT p.name, s.units FROM sale_entries s JOIN products p ON (p.bakery_id, p.code) = (s.bakery_id, s.product_code)
     WHERE s.bakery_id = $1 AND s.id::text = $2 AND s.cancelled_at IS NULL`, [bakeryId, params.id.toLowerCase()]);
  return sale as typeof sale | undefined;
}

async function readMorningCount({ pool, bakeryId, params }: WriteContext) {
  const { rows: [count] } = await pool.query<{ name: string; units: number }>(
    `SELECT p.name, r.morning_units AS units FROM daily_product_results r JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     WHERE r.bakery_id = $1 AND r.business_date::text = $2 AND r.product_code = $3`, [bakeryId, params.date, params.code]);
  return count as typeof count | undefined;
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
  "PUT /operation-days/:date/morning/:code": async (context) => {
    const { params, body } = context;
    const count = await readMorningCount(context);
    return () => !count || count.units === body.units ? null : {
      summary: `Mengubah hitungan stok pagi ${count.name}`,
      changes: [{ label: "Layak jual", before: amount(count.units, "roti"), after: amount(body.units, "roti") }, onDate(params.date)],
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
  "POST /operation-days/:date/production-close": aboutProduct("Menutup rencana", "Status", () => "Ditutup", readPlanClosing),
  "POST /operation-days/:date/production-stage": aboutProduct("Mencatat hasil produksi", "Hasil",
    ({ units, trays }) => `${amount(units, "roti")} dari ${amount(trays, "loyang")}`),
  "POST /operation-days/:date/sales": aboutProduct("Mencatat penjualan", "Terjual", ({ units }) => amount(units, "roti")),
  "DELETE /operation-days/:date/sales/:id": async (context) => {
    const sale = await readSale(context);
    return () => sale ? {
      ...inOrder(context.params.id), summary: `Menghapus penjualan ${sale.name}`, changes: [{ label: "Terjual", before: amount(sale.units, "roti"), after: "Dihapus" }, onDate(context.params.date)],
    } : null;
  },
  "PUT /operation-days/:date/sale-sources/:code/:id": async (context) => {
    const sale = await readSale(context);
    return () => sale ? { summary: `Mengoreksi asal stok penjualan ${sale.name}`, changes: [onDate(context.params.date)] } : null;
  },
  "POST /operation-days/:date/stockout": aboutProduct("Mencatat stok habis", "Permintaan yang tidak terpenuhi",
    ({ unmetUnits }) => unmetUnits === null ? "Tidak diketahui" : amount(unmetUnits, "roti")),
  // A day is closed once and followed by one day, so its date is all the id these two need.
  "POST /closing/:date": (context) => async () => {
    const { params, body } = context;
    const name = await readNames(context, "products");
    const sorted = (body.selections as ClosingSelection[]).map(({ productCode, allocation }) => ({
      label: name(productCode),
      after: closingActions.filter(({ key }) => allocation[key]).map(({ key, label }) => `${label} ${allocation[key]}`).join(", ") || "Tidak ada sisa",
    }));
    return { ...inOrder(params.date), summary: "Menutup hari", changes: [...sorted, onDate(params.date)] };
  },
  "POST /operation-days/:date/next": ({ params, body }) => () => ({
    ...inOrder(params.date), summary: "Memulai hari berikutnya",
    changes: [{ label: "Tanggal operasional", before: longDate(params.date), after: longDate(String(body.nextDate)) }],
  }),
  "POST /drying/exits": (context) => async () => {
    const name = await readNames(context, "products");
    const { id, productCode, units, kind } = context.body;
    return {
      ...inOrder(id), summary: `Mencatat ${name(productCode)} keluar`,
      changes: [{ label: kind === "sale" ? "Terjual" : "Keluar untuk tujuan lain", after: amount(units, "satuan") }],
    };
  },
};
