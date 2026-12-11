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
  bakery_id, business_date, product_code, morning_units, produced_units, sold_units, unit_cost_idr
)
VALUES
  ('dapur-unyil', '2026-12-12', 'UNY-CKT', 8, 72, 76, 2000),
  ('dapur-unyil', '2026-12-12', 'UNY-KJU', 6, 60, 56, 2200),
  ('dapur-unyil', '2026-12-12', 'UNY-SOS', 0, 48, 48, 2300),
  ('dapur-unyil', '2026-12-12', 'UNY-ABN', 6, 24, 30, 2400)
ON CONFLICT DO NOTHING;
