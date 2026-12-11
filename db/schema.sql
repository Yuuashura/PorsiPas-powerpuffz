CREATE TABLE IF NOT EXISTS bakeries (
  id text PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  bakery_id text REFERENCES bakeries(id),
  code text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Manis', 'Gurih', 'Olahan')),
  variety text NOT NULL,
  photo_index smallint NOT NULL CHECK (photo_index BETWEEN 0 AND 5),
  units_per_tray integer NOT NULL CHECK (units_per_tray > 0),
  PRIMARY KEY (bakery_id, code)
);

CREATE TABLE IF NOT EXISTS production_days (
  bakery_id text REFERENCES bakeries(id),
  business_date date NOT NULL,
  discarded_units integer NOT NULL DEFAULT 0 CHECK (discarded_units >= 0),
  waste_cost_idr integer CHECK (waste_cost_idr >= 0),
  PRIMARY KEY (bakery_id, business_date)
);

ALTER TABLE production_days ADD COLUMN IF NOT EXISTS closed_at timestamptz;

CREATE TABLE IF NOT EXISTS production_plan (
  bakery_id text,
  business_date date NOT NULL,
  product_code text NOT NULL,
  forecast_units integer NOT NULL CHECK (forecast_units >= 0),
  morning_units integer NOT NULL CHECK (morning_units >= 0),
  planned_trays integer NOT NULL CHECK (planned_trays >= 0),
  PRIMARY KEY (bakery_id, business_date, product_code),
  FOREIGN KEY (bakery_id, business_date) REFERENCES production_days,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);

CREATE TABLE IF NOT EXISTS daily_product_results (
  bakery_id text,
  business_date date,
  product_code text,
  morning_units integer NOT NULL CHECK (morning_units >= 0),
  produced_units integer NOT NULL CHECK (produced_units >= 0),
  sold_units integer NOT NULL CHECK (sold_units BETWEEN 0 AND morning_units + produced_units),
  unit_cost_idr integer CHECK (unit_cost_idr >= 0),
  stored_units integer CHECK (stored_units >= 0),
  processed_units integer CHECK (processed_units >= 0),
  redirected_units integer CHECK (redirected_units >= 0),
  discarded_units integer CHECK (discarded_units >= 0),
  PRIMARY KEY (bakery_id, business_date, product_code),
  FOREIGN KEY (bakery_id, business_date) REFERENCES production_days,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products,
  CHECK (num_nonnulls(stored_units, processed_units, redirected_units, discarded_units) IN (0, 4)),
  CHECK (stored_units + processed_units + redirected_units + discarded_units =
         morning_units + produced_units - sold_units)
);

CREATE TABLE IF NOT EXISTS drying_batches (
  bakery_id text,
  id text NOT NULL,
  business_date date NOT NULL,
  product_code text NOT NULL,
  output_pieces integer CHECK (output_pieces BETWEEN 0 AND 1000000),
  confirmed_at timestamptz,
  PRIMARY KEY (bakery_id, id),
  FOREIGN KEY (bakery_id, business_date) REFERENCES production_days,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products,
  CHECK ((output_pieces IS NULL) = (confirmed_at IS NULL))
);

CREATE TABLE IF NOT EXISTS drying_inputs (
  bakery_id text,
  batch_id text NOT NULL,
  product_code text NOT NULL,
  input_units integer NOT NULL CHECK (input_units > 0),
  PRIMARY KEY (bakery_id, batch_id, product_code),
  FOREIGN KEY (bakery_id, batch_id) REFERENCES drying_batches,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);
