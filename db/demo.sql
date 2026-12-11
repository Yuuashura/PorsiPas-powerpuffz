INSERT INTO bakeries (id, name)
VALUES ('dapur-unyil', 'Dapur Unyil')
ON CONFLICT DO NOTHING;

INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray)
VALUES
  ('dapur-unyil', 'UNY-CKT', 'Unyil Cokelat', 'Manis', 'Isi cokelat', 0, 12),
  ('dapur-unyil', 'UNY-KJU', 'Unyil Keju', 'Manis', 'Topping keju', 1, 12),
  ('dapur-unyil', 'UNY-SOS', 'Unyil Sosis', 'Gurih', 'Isi sosis', 2, 12),
  ('dapur-unyil', 'UNY-ABN', 'Unyil Abon', 'Gurih', 'Tabur abon', 3, 12),
  ('dapur-unyil', 'OLH-KRG', 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 5, 1)
ON CONFLICT DO NOTHING;

INSERT INTO production_days (bakery_id, business_date)
VALUES ('dapur-unyil', '2026-12-12')
ON CONFLICT DO NOTHING;

INSERT INTO production_plan (
  bakery_id, business_date, product_code, forecast_units, morning_units, planned_trays
)
VALUES
  ('dapur-unyil', '2026-12-12', 'UNY-CKT', 83, 8, 6),
  ('dapur-unyil', '2026-12-12', 'UNY-KJU', 62, 6, 5),
  ('dapur-unyil', '2026-12-12', 'UNY-SOS', 48, 0, 4),
  ('dapur-unyil', '2026-12-12', 'UNY-ABN', 30, 6, 2)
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
  ('dapur-unyil', 'ABON', 'Abon', 3000, 130000)
ON CONFLICT DO NOTHING;

INSERT INTO recipe_materials (bakery_id, product_code, material_code, grams_per_tray)
SELECT 'dapur-unyil', product_code, material_code, grams_per_tray
FROM (VALUES
  ('UNY-CKT', 'ADONAN', 600), ('UNY-CKT', 'COKELAT', 120),
  ('UNY-KJU', 'ADONAN', 600), ('UNY-KJU', 'KEJU', 100),
  ('UNY-SOS', 'ADONAN', 600), ('UNY-SOS', 'SOSIS', 120),
  ('UNY-ABN', 'ADONAN', 600), ('UNY-ABN', 'ABON', 100)
) AS recipe(product_code, material_code, grams_per_tray)
ON CONFLICT DO NOTHING;
