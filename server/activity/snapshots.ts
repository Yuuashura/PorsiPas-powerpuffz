import type { Pool } from "pg";
import type { ActivityChange } from "../../shared/activity";

/** What a write route received. Its body was validated by the route before any description reads it. */
export type WriteContext = { pool: Pool; bakeryId: string; params: Record<string, string>; body: Record<string, unknown> };
export type ChangeEntry = { summary: string; changes?: ActivityChange[]; operationId?: string };
/** Runs before the write to remember the old state, and returns what to note once the write succeeded. Null means nothing changed. */
export type Describe = (context: WriteContext) => Finish | Promise<Finish>;
export type Finish = () => ChangeEntry | null | Promise<ChangeEntry | null>;

type Snapshot = Record<string, string | null>;

const numbers = new Intl.NumberFormat("id-ID");
const dates = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
export const amount = (value: unknown, unit: string) => `${numbers.format(Number(value))} ${unit}`;
export const rupiah = (value: unknown) => `Rp${numbers.format(Number(value))}`;
export const longDate = (isoDay: string) => dates.format(new Date(isoDay));
export const onDate = (isoDay: string): ActivityChange => ({ label: "Tanggal operasional", after: longDate(isoDay) });

export function compare(before: Snapshot, after: Snapshot): ActivityChange[] {
  return Object.keys(after).filter((label) => before[label] !== after[label])
    .map((label) => ({ label, before: before[label] ?? "Kosong", after: after[label] ?? "Kosong" }));
}

export function describeNew(snapshot: Snapshot): ActivityChange[] {
  return Object.entries(snapshot).flatMap(([label, after]) => after === null ? [] : [{ label, after }]);
}

export function describeRemoved(snapshot: Snapshot): ActivityChange[] {
  return describeNew(snapshot).map(({ label, after }) => ({ label, before: after, after: "dihapus" }));
}

export async function readNames({ pool, bakeryId }: WriteContext, table: "products" | "materials") {
  const { rows } = await pool.query<{ code: string; name: string }>(`SELECT code, name FROM ${table} WHERE bakery_id = $1`, [bakeryId]);
  const names = new Map(rows.map(({ code, name }) => [code, name]));
  return (code: unknown) => names.get(String(code)) ?? String(code);
}

export async function readProduct({ pool, bakeryId }: WriteContext, code: string) {
  const { rows: [product] } = await pool.query<{ name: string; photo: string | null; details: Snapshot }>(
    `SELECT p.name, md5(p.photo_data) AS photo, json_build_object(
       'Nama', p.name, 'Jenis', p.kind, 'Varian', NULLIF(p.variety, ''),
       'Roti per loyang', CASE WHEN p.kind <> 'Olahan' THEN p.units_per_tray::text END, 'Satuan stok', p.stock_unit,
       'Resep per loyang', (SELECT string_agg(m.name || ' ' || r.grams_per_tray || ' g', ', ' ORDER BY m.name)
         FROM recipe_materials r JOIN materials m ON (m.bakery_id, m.code) = (r.bakery_id, r.material_code)
         WHERE r.bakery_id = p.bakery_id AND r.product_code = p.code)) AS details
     FROM products p WHERE p.bakery_id = $1 AND p.code = $2`, [bakeryId, code],
  );
  return product as typeof product | undefined;
}

export async function readShopProfile({ pool, bakeryId }: WriteContext) {
  const { rows: [profile] } = await pool.query<{ details: Snapshot }>(
    `SELECT json_build_object('Nama toko', name, 'Zona waktu', timezone, 'Jam buka', left(opens_at::text, 5),
       'Jam tutup', left(closes_at::text, 5), 'Kapasitas oven', daily_tray_capacity || ' loyang') AS details
     FROM bakeries WHERE id = $1`, [bakeryId],
  );
  return profile.details;
}

export async function readPlannedTrays({ pool, bakeryId, params }: WriteContext) {
  const { rows } = await pool.query<{ name: string; trays: string }>(
    `SELECT p.name, plan.planned_trays || ' loyang' AS trays FROM production_plan plan
     JOIN products p ON (p.bakery_id, p.code) = (plan.bakery_id, plan.product_code)
     WHERE plan.bakery_id = $1 AND plan.business_date::text = $2 ORDER BY p.name`, [bakeryId, params.date],
  );
  return Object.fromEntries(rows.map(({ name, trays }) => [name, trays])) as Snapshot;
}
