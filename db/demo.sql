INSERT INTO bakeries (id, name, daily_tray_capacity)
VALUES ('dapur-unyil', 'Dapur Unyil', 20)
ON CONFLICT DO NOTHING;

INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray)
VALUES
  ('dapur-unyil', 'UNY-CKT', 'Unyil Cokelat', 'Manis', 'Isi cokelat', 0, 12),
  ('dapur-unyil', 'UNY-KJU', 'Unyil Keju', 'Manis', 'Topping keju', 1, 12),
  ('dapur-unyil', 'UNY-SOS', 'Unyil Sosis', 'Gurih', 'Isi sosis', 2, 12),
  ('dapur-unyil', 'UNY-ABN', 'Unyil Abon', 'Gurih', 'Tabur abon', 3, 12),
  ('dapur-unyil', 'UNY-SUS', 'Unyil Susu', 'Manis', 'Isi susu', 4, 12),
  ('dapur-unyil', 'OLH-KRG', 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 5, 1)
ON CONFLICT DO NOTHING;

INSERT INTO production_days (bakery_id, business_date)
VALUES ('dapur-unyil', '2026-12-12')
ON CONFLICT DO NOTHING;

INSERT INTO production_plan (
  bakery_id, business_date, product_code, forecast_units, morning_units, planned_trays, units_per_tray
)
VALUES
  ('dapur-unyil', '2026-12-12', 'UNY-CKT', 83, 8, 6, 12),
  ('dapur-unyil', '2026-12-12', 'UNY-KJU', 62, 6, 5, 12),
  ('dapur-unyil', '2026-12-12', 'UNY-SOS', 48, 0, 4, 12),
  ('dapur-unyil', '2026-12-12', 'UNY-ABN', 30, 6, 2, 12)
ON CONFLICT DO NOTHING;

INSERT INTO daily_product_results (
  bakery_id, business_date, product_code, opening_units, morning_units, produced_units,
  sold_units, unit_cost_idr, morning_confirmed_at
)
SELECT 'dapur-unyil', DATE '2026-12-12', code, morning, morning, produced, sold, cost, now()
FROM (VALUES ('UNY-CKT', 8, 72, 76, 2000), ('UNY-KJU', 6, 60, 56, 2200),
             ('UNY-SOS', 0, 48, 48, 2300), ('UNY-ABN', 6, 24, 30, 2400))
  AS sample(code, morning, produced, sold, cost)
ON CONFLICT DO NOTHING;

INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
VALUES
  ('dapur-unyil', 'ADONAN', 'Adonan dasar', 24000, 25000),
  ('dapur-unyil', 'COKELAT', 'Isian cokelat', 5000, 75000),
  ('dapur-unyil', 'KEJU', 'Keju', 4000, 115000),
  ('dapur-unyil', 'SOSIS', 'Sosis', 4000, 110000),
  ('dapur-unyil', 'ABON', 'Abon', 3000, 130000),
  ('dapur-unyil', 'SUSU', 'Isian susu', 3000, 65000)
ON CONFLICT DO NOTHING;

INSERT INTO recipe_materials (bakery_id, product_code, material_code, grams_per_tray)
SELECT 'dapur-unyil', product_code, material_code, grams_per_tray
FROM (VALUES
  ('UNY-CKT', 'ADONAN', 600), ('UNY-CKT', 'COKELAT', 120),
  ('UNY-KJU', 'ADONAN', 600), ('UNY-KJU', 'KEJU', 100),
  ('UNY-SOS', 'ADONAN', 600), ('UNY-SOS', 'SOSIS', 120),
  ('UNY-ABN', 'ADONAN', 600), ('UNY-ABN', 'ABON', 100),
  ('UNY-SUS', 'ADONAN', 600), ('UNY-SUS', 'SUSU', 110)
) AS recipe(product_code, material_code, grams_per_tray)
ON CONFLICT DO NOTHING;

-- Import the simulated FigCraft history only for dates this seed creates.
WITH sample AS (
  SELECT DATE '2026-12-05' + day_offset AS business_date, chocolate, cheese
  FROM (VALUES (0, 71, NULL), (1, 74, 54), (2, 77, NULL), (3, 80, 56),
               (4, 83, 57), (5, 86, NULL), (6, 89, 59)) AS input(day_offset, chocolate, cheese)
), added AS (
  INSERT INTO production_days (bakery_id, business_date, closed_at, waste_cost_idr)
  SELECT 'dapur-unyil', business_date, business_date::timestamp, 0 FROM sample
  ON CONFLICT DO NOTHING
  RETURNING business_date, closed_at
)
INSERT INTO daily_product_results (
  bakery_id, business_date, product_code, morning_units, produced_units, sold_units,
  morning_confirmed_at, stored_units, processed_units, redirected_units, discarded_units
)
SELECT 'dapur-unyil', sample.business_date, entry.product_code, 0, entry.units, entry.units,
       added.closed_at, 0, 0, 0, 0
FROM sample JOIN added USING (business_date)
CROSS JOIN LATERAL (VALUES ('UNY-CKT', chocolate), ('UNY-KJU', cheese)) AS entry(product_code, units)
WHERE entry.units IS NOT NULL;
