import type { ShiftStock } from "../../shared/shifts";
import { amount, onDate, readNames, type Describe } from "./snapshots";

export const shiftChanges: Record<string, Describe> = {
  // A day starts once, so its date is all the id this needs.
  "POST /shifts/start": ({ pool, bakeryId }) => async () => {
    const { rows } = await pool.query<{ date: string }>(
      "SELECT business_date::text AS date FROM production_shifts WHERE bakery_id = $1 AND ended_at IS NULL", [bakeryId]);
    return { operationId: rows.at(0)?.date, summary: "Memulai hari produksi" };
  },
  "POST /shifts/:date/:shift/production": (context) => async () => {
    const name = await readNames(context, "products");
    const { body, params } = context;
    return {
      operationId: String(body.id), summary: `Mencatat hasil produksi ${name(body.productCode)}`,
      changes: [{ label: "Hasil", after: amount(body.producedUnits, "roti") }, { label: "Shift", after: params.shift }, onDate(params.date)],
    };
  },
  "POST /shifts/:date/:shift/end": (context) => async () => {
    const name = await readNames(context, "products");
    const { body, params } = context;
    const counts = (body.counts as ShiftStock[]).map(({ productCode, physicalUnits }) => ({ label: name(productCode), after: amount(physicalUnits, "roti") }));
    return {
      operationId: String(body.id), summary: body.ending === "closing" ? "Menutup hari" : `Mengakhiri shift ${params.shift}`,
      changes: [...counts, onDate(params.date)],
    };
  },
};
