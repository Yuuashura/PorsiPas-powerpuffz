INSERT INTO bakeries (id, name)
VALUES ('dapur-roti', 'Dapur Roti')
ON CONFLICT DO NOTHING;

INSERT INTO products (bakery_id, code, name, kind, variety, photo_index)
VALUES
  ('dapur-roti', 'ROTI-CKT', 'Roti Cokelat', 'Manis', 'Isi cokelat', 0),
  ('dapur-roti', 'ROTI-KJU', 'Roti Keju', 'Manis', 'Topping keju', 1),
  ('dapur-roti', 'ROTI-SOS', 'Roti Sosis', 'Gurih', 'Isi sosis', 2),
  ('dapur-roti', 'ROTI-ABN', 'Roti Abon', 'Gurih', 'Tabur abon', 3),
  ('dapur-roti', 'ROTI-SUS', 'Roti Susu', 'Manis', 'Isi susu', 4),
  ('dapur-roti', 'OLH-KRG', 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 5)
ON CONFLICT DO NOTHING;

INSERT INTO materials (bakery_id, code, name, stock_grams)
VALUES
  ('dapur-roti', 'ADONAN', 'Adonan dasar', 24000),
  ('dapur-roti', 'COKELAT', 'Isian cokelat', 5000),
  ('dapur-roti', 'KEJU', 'Keju', 4000),
  ('dapur-roti', 'SOSIS', 'Sosis', 4000),
  ('dapur-roti', 'ABON', 'Abon', 3000),
  ('dapur-roti', 'SUSU', 'Isian susu', 3000)
ON CONFLICT DO NOTHING;
