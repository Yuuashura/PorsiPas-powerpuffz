DO $$
DECLARE
  sample_id constant text := 'demo-perencanaan-porsipas';
  today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  INSERT INTO bakeries (id, name, daily_tray_capacity, operation_mode)
  VALUES (sample_id, 'Toko Roti Hangat', 12, 'planning');

  INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray, stock_unit)
  VALUES
    (sample_id, 'ROTI-CKT', 'Roti Cokelat', 'Manis', 'Isi cokelat', 0, 12, NULL),
    (sample_id, 'ROTI-KJU', 'Roti Keju', 'Gurih', 'Topping keju', 1, 10, NULL),
    (sample_id, 'OLH-KRG', 'Roti Kering', 'Olahan', 'Roti panggang renyah', 5, 1, 'bungkus'),
    (sample_id, 'OLH-PDG', 'Puding Roti', 'Olahan', 'Puding panggang', NULL, 1, 'porsi');

  INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
  VALUES (sample_id, 'ADONAN', 'Adonan dasar', 20000, 25000),
         (sample_id, 'COKELAT', 'Isian cokelat', 3500, 75000),
         (sample_id, 'KEJU', 'Keju parut', 2000, 115000);

  INSERT INTO recipe_materials (bakery_id, product_code, material_code, grams_per_tray)
  VALUES (sample_id, 'ROTI-CKT', 'ADONAN', 600), (sample_id, 'ROTI-CKT', 'COKELAT', 120),
         (sample_id, 'ROTI-KJU', 'ADONAN', 550), (sample_id, 'ROTI-KJU', 'KEJU', 100);

  INSERT INTO production_days (bakery_id, business_date) VALUES (sample_id, today);
  INSERT INTO daily_product_results
    (bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units, unit_cost_idr)
  VALUES (sample_id, today, 'ROTI-CKT', 4, 0, 0, 0, 1792),
         (sample_id, today, 'ROTI-KJU', 8, 0, 0, 0, 2300);

  INSERT INTO sales_history_imports (bakery_id, product_code, business_date, sold_units)
  SELECT sample_id, product_code, today - day_offset, units
  FROM (VALUES (7, 71, 32), (6, 74, 33), (5, 77, 34), (4, 80, 35),
               (3, 83, 36), (2, 86, 37), (1, 89, 38)) AS sample(day_offset, chocolate, cheese)
  CROSS JOIN LATERAL (VALUES ('ROTI-CKT', chocolate), ('ROTI-KJU', cheese)) AS item(product_code, units);
END $$;
