INSERT INTO bakeries (id, name)
VALUES ('dapur-unyil', 'Dapur Unyil')
ON CONFLICT DO NOTHING;

INSERT INTO products (bakery_id, code, name, kind, variety, photo_index)
VALUES
  ('dapur-unyil', 'UNY-CKT', 'Unyil Cokelat', 'Manis', 'Isi cokelat', 0),
  ('dapur-unyil', 'UNY-KJU', 'Unyil Keju', 'Manis', 'Topping keju', 1),
  ('dapur-unyil', 'UNY-SOS', 'Unyil Sosis', 'Gurih', 'Isi sosis', 2),
  ('dapur-unyil', 'UNY-ABN', 'Unyil Abon', 'Gurih', 'Tabur abon', 3),
  ('dapur-unyil', 'UNY-SUS', 'Unyil Susu', 'Manis', 'Isi susu', 4),
  ('dapur-unyil', 'OLH-KRG', 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 5)
ON CONFLICT DO NOTHING;

INSERT INTO materials (bakery_id, code, name, stock_grams)
VALUES
  ('dapur-unyil', 'ADONAN', 'Adonan dasar', 24000),
  ('dapur-unyil', 'COKELAT', 'Isian cokelat', 5000),
  ('dapur-unyil', 'KEJU', 'Keju', 4000),
  ('dapur-unyil', 'SOSIS', 'Sosis', 4000),
  ('dapur-unyil', 'ABON', 'Abon', 3000),
  ('dapur-unyil', 'SUSU', 'Isian susu', 3000)
ON CONFLICT DO NOTHING;
