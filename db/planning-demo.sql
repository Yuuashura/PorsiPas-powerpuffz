-- Create the sample bakery as a separate account without resetting its transactions on subsequent runs.
DO $$
DECLARE
  demo_id constant text := 'demo-perencanaan-porsipas';
  today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  INSERT INTO bakeries (id, name, daily_tray_capacity, operation_mode)
  VALUES (demo_id, 'Toko Roti Hangat', 12, 'planning')
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF;

  INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray, stock_unit)
  VALUES
    (demo_id, 'UNY-CKT', 'Unyil Cokelat', 'Manis', 'Isi cokelat', 0, 12, NULL),
    (demo_id, 'UNY-KJU', 'Unyil Keju', 'Gurih', 'Topping keju', 1, 10, NULL),
    (demo_id, 'OLH-KRG', 'Roti Kering', 'Olahan', 'Roti panggang renyah', 5, 1, 'bungkus'),
    (demo_id, 'OLH-PDG', 'Puding Roti', 'Olahan', 'Puding panggang', NULL, 1, 'porsi');

  INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
  VALUES (demo_id, 'ADONAN', 'Adonan dasar', 20000, 25000),
         (demo_id, 'COKELAT', 'Isian cokelat', 3500, 75000),
         (demo_id, 'KEJU', 'Keju parut', 2000, 115000);

  INSERT INTO recipe_materials (bakery_id, product_code, material_code, grams_per_tray)
  VALUES (demo_id, 'UNY-CKT', 'ADONAN', 600), (demo_id, 'UNY-CKT', 'COKELAT', 120),
         (demo_id, 'UNY-KJU', 'ADONAN', 550), (demo_id, 'UNY-KJU', 'KEJU', 100);

  INSERT INTO production_days (bakery_id, business_date) VALUES (demo_id, today);
  INSERT INTO daily_product_results
    (bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units, unit_cost_idr)
  VALUES (demo_id, today, 'UNY-CKT', 4, 0, 0, 0, 1792),
         (demo_id, today, 'UNY-KJU', 8, 0, 0, 0, 2300);

  INSERT INTO sales_history_imports (bakery_id, product_code, business_date, sold_units)
  SELECT demo_id, product_code, today - day_offset, units
  FROM (VALUES (7, 71, 32), (6, 74, 33), (5, 77, 34), (4, 80, 35),
               (3, 83, 36), (2, 86, 37), (1, 89, 38)) AS sample(day_offset, chocolate, cheese)
  CROSS JOIN LATERAL (VALUES ('UNY-CKT', chocolate), ('UNY-KJU', cheese)) AS item(product_code, units);
END $$;
