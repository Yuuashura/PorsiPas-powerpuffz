CREATE TABLE IF NOT EXISTS bakeries (
  id text PRIMARY KEY,
  name text NOT NULL
);

ALTER TABLE bakeries ADD COLUMN IF NOT EXISTS daily_tray_capacity integer CHECK (daily_tray_capacity > 0);
ALTER TABLE bakeries ADD COLUMN IF NOT EXISTS operation_mode text NOT NULL DEFAULT 'shift'
  CHECK (operation_mode IN ('shift', 'planning'));
ALTER TABLE bakeries
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  ADD COLUMN IF NOT EXISTS opens_at time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS closes_at time NOT NULL DEFAULT '18:00';

CREATE TABLE IF NOT EXISTS workspace_accounts (
  email text PRIMARY KEY,
  bakery_id text NOT NULL UNIQUE REFERENCES bakeries(id),
  password_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_sessions (
  token_hash text PRIMARY KEY,
  bakery_id text NOT NULL REFERENCES bakeries(id),
  expires_at timestamptz NOT NULL
);

ALTER TABLE workspace_accounts ADD COLUMN IF NOT EXISTS disabled_at timestamptz;

-- Accounts opened by the superadmin sign in with their email and have no username.
ALTER TABLE workspace_accounts ADD COLUMN IF NOT EXISTS username text UNIQUE CHECK (username = lower(username));

CREATE TABLE IF NOT EXISTS email_codes (
  token_hash text PRIMARY KEY,
  purpose text NOT NULL,
  email text NOT NULL,
  code_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
ALTER TABLE email_codes DROP COLUMN IF EXISTS attempts_left;
ALTER TABLE email_codes DROP CONSTRAINT IF EXISTS email_codes_purpose_check;
ALTER TABLE email_codes ADD CONSTRAINT email_codes_purpose_check CHECK (purpose IN ('registration', 'password-reset', 'current-email', 'email-change'));
CREATE INDEX IF NOT EXISTS email_codes_by_address ON email_codes (email, purpose, created_at);

CREATE TABLE IF NOT EXISTS pending_registrations (
  token_hash text PRIMARY KEY REFERENCES email_codes(token_hash) ON DELETE CASCADE,
  username text NOT NULL,
  password_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS pending_email_changes (
  token_hash text PRIMARY KEY REFERENCES email_codes(token_hash) ON DELETE CASCADE,
  bakery_id text NOT NULL REFERENCES bakeries(id)
);
-- Set once the code sent to the current address was entered. Only then may another address be chosen.
ALTER TABLE pending_email_changes ADD COLUMN IF NOT EXISTS proven_at timestamptz;

-- Wrong codes are counted per address, because every new code would otherwise start a new count.
CREATE TABLE IF NOT EXISTS code_failures (
  email text PRIMARY KEY,
  day_ends_at timestamptz NOT NULL,
  day_failures smallint NOT NULL,
  banned_until timestamptz,
  visitors text[] NOT NULL
);
ALTER TABLE code_failures DROP COLUMN IF EXISTS minute_ends_at, DROP COLUMN IF EXISTS minute_failures;

CREATE TABLE IF NOT EXISTS account_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bakery_id text NOT NULL REFERENCES bakeries(id),
  kind text NOT NULL CHECK (kind IN ('sign-in', 'account', 'change')),
  summary text NOT NULL,
  changes jsonb NOT NULL DEFAULT '[]',
  visitor text,
  device text,
  operation_id text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bakery_id, operation_id)
);
CREATE INDEX IF NOT EXISTS account_activity_latest ON account_activity (bakery_id, id DESC);

CREATE TABLE IF NOT EXISTS superadmins (
  email text PRIMARY KEY,
  password_hash text NOT NULL
);

-- One row for the whole website. The admin changes it on the website page.
CREATE TABLE IF NOT EXISTS site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  contact_whatsapp text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  contact_hours text NOT NULL DEFAULT '',
  home_notice text NOT NULL DEFAULT '',
  registration_open boolean NOT NULL DEFAULT true
);

-- Every shop sees a message from its first to its last day, counted in the time zone of that shop.
CREATE TABLE IF NOT EXISTS announcements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message text NOT NULL,
  first_day date NOT NULL,
  last_day date NOT NULL CHECK (last_day >= first_day)
);

-- A session belongs to either one bakery or the superadmin, never both.
ALTER TABLE workspace_sessions
  ALTER COLUMN bakery_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS superadmin_email text REFERENCES superadmins(email) ON DELETE CASCADE
    CHECK (num_nonnulls(bakery_id, superadmin_email) = 1);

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

ALTER TABLE products ADD COLUMN IF NOT EXISTS photo_data text CHECK (length(photo_data) <= 705000);
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_unit text CHECK (stock_unit IN ('keping', 'bungkus', 'porsi'));
ALTER TABLE products ALTER COLUMN photo_index DROP NOT NULL;

CREATE TABLE IF NOT EXISTS production_days (
  bakery_id text REFERENCES bakeries(id),
  business_date date NOT NULL,
  waste_cost_idr integer CHECK (waste_cost_idr >= 0),
  PRIMARY KEY (bakery_id, business_date)
);

ALTER TABLE production_days ADD COLUMN IF NOT EXISTS closed_at timestamptz;
-- The total of a whole day can exceed an integer even when every bread cost fits.
ALTER TABLE production_days ALTER COLUMN waste_cost_idr TYPE bigint;

CREATE TABLE IF NOT EXISTS production_plan (
  bakery_id text,
  business_date date NOT NULL,
  product_code text NOT NULL,
  -- Only earlier versions filled these two in. A plan now follows the forecast and the stock of its day.
  forecast_units integer CHECK (forecast_units >= 0),
  morning_units integer CHECK (morning_units >= 0),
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

ALTER TABLE daily_product_results
  ADD COLUMN IF NOT EXISTS remaining_units integer GENERATED ALWAYS AS (morning_units + produced_units - sold_units) STORED,
  ADD COLUMN IF NOT EXISTS opening_units integer NOT NULL DEFAULT 0 CHECK (opening_units >= 0),
  ADD COLUMN IF NOT EXISTS morning_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS manual_forecast_units integer CHECK (manual_forecast_units >= 0),
  ADD COLUMN IF NOT EXISTS stockout_at timestamptz,
  ADD COLUMN IF NOT EXISTS unmet_units integer CHECK (unmet_units >= 0),
  -- Bread stored yesterday that was no longer fit for sale. Null means its cost is unknown.
  ADD COLUMN IF NOT EXISTS morning_waste_cost_idr bigint CHECK (morning_waste_cost_idr >= 0);

-- Existing sales and closed days were imported as already confirmed.
UPDATE daily_product_results r
SET opening_units = r.morning_units, morning_confirmed_at = COALESCE(d.closed_at, now())
FROM production_days d
WHERE (d.bakery_id, d.business_date) = (r.bakery_id, r.business_date)
  AND r.morning_confirmed_at IS NULL AND (r.morning_units > 0 OR r.sold_units > 0 OR d.closed_at IS NOT NULL);

CREATE TABLE IF NOT EXISTS sale_entries (
  bakery_id text,
  business_date date,
  id uuid,
  product_code text NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bakery_id, business_date, id),
  FOREIGN KEY (bakery_id, business_date, product_code) REFERENCES daily_product_results
);

-- A cancelled sale stays on record, so a late repeat of the same request cannot sell the bread again.
ALTER TABLE sale_entries ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
-- Staff named the origin of this bread by hand. The others follow FIFO, also after the morning count was corrected.
ALTER TABLE sale_entries ADD COLUMN IF NOT EXISTS origin_chosen boolean NOT NULL DEFAULT false;

ALTER TABLE production_plan
  ADD COLUMN IF NOT EXISTS closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS units_per_tray integer CHECK (units_per_tray > 0),
  ALTER COLUMN forecast_units DROP NOT NULL,
  ALTER COLUMN morning_units DROP NOT NULL;

-- Preserve batch size before catalog edits can change the product's current yield.
UPDATE production_plan r SET units_per_tray = p.units_per_tray
FROM products p
WHERE (p.bakery_id, p.code) = (r.bakery_id, r.product_code) AND r.units_per_tray IS NULL AND r.planned_trays > 0;

CREATE TABLE IF NOT EXISTS materials (
  bakery_id text REFERENCES bakeries(id),
  code text,
  name text NOT NULL,
  stock_grams integer NOT NULL CHECK (stock_grams >= 0),
  cost_per_kg_idr integer NOT NULL CHECK (cost_per_kg_idr >= 0),
  PRIMARY KEY (bakery_id, code)
);

CREATE TABLE IF NOT EXISTS material_stock_adjustments (
  bakery_id text,
  id uuid,
  material_code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('receipt', 'correction')),
  before_grams integer NOT NULL CHECK (before_grams >= 0),
  after_grams integer NOT NULL CHECK (after_grams >= 0),
  note text NOT NULL CHECK (char_length(note) <= 240),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (bakery_id, id),
  FOREIGN KEY (bakery_id, material_code) REFERENCES materials,
  CHECK ((kind = 'receipt' AND after_grams > before_grams)
    OR (kind = 'correction' AND before_grams <> after_grams AND length(trim(note)) > 0))
);

CREATE INDEX IF NOT EXISTS material_stock_adjustments_recent
  ON material_stock_adjustments (bakery_id, recorded_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS recipe_materials (
  bakery_id text,
  product_code text,
  material_code text,
  grams_per_tray integer NOT NULL CHECK (grams_per_tray > 0),
  PRIMARY KEY (bakery_id, product_code, material_code),
  FOREIGN KEY (bakery_id, product_code) REFERENCES products,
  FOREIGN KEY (bakery_id, material_code) REFERENCES materials
);

CREATE TABLE IF NOT EXISTS production_stages (
  bakery_id text,
  business_date date,
  id uuid,
  product_code text NOT NULL,
  trays integer NOT NULL CHECK (trays > 0),
  units integer NOT NULL CHECK (units >= 0),
  material_cost_idr bigint NOT NULL CHECK (material_cost_idr >= 0),
  material_usage jsonb NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bakery_id, business_date, id),
  FOREIGN KEY (bakery_id, business_date, product_code) REFERENCES production_plan,
  FOREIGN KEY (bakery_id, business_date, product_code) REFERENCES daily_product_results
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

CREATE TABLE IF NOT EXISTS bread_lots (
  bakery_id text,
  business_date date,
  product_code text,
  id text,
  origin_date date NOT NULL,
  origin_at timestamptz NOT NULL,
  source text NOT NULL CHECK (source IN ('opening', 'production', 'legacy')),
  available_units integer NOT NULL CHECK (available_units >= 0),
  unit_cost_idr integer CHECK (unit_cost_idr >= 0),
  stored_units integer NOT NULL DEFAULT 0 CHECK (stored_units >= 0),
  processed_units integer NOT NULL DEFAULT 0 CHECK (processed_units >= 0),
  redirected_units integer NOT NULL DEFAULT 0 CHECK (redirected_units >= 0),
  discarded_units integer NOT NULL DEFAULT 0 CHECK (discarded_units >= 0),
  PRIMARY KEY (bakery_id, business_date, product_code, id),
  FOREIGN KEY (bakery_id, business_date, product_code) REFERENCES daily_product_results
);

CREATE TABLE IF NOT EXISTS sale_lot_sources (
  bakery_id text,
  business_date date,
  sale_id uuid,
  product_code text NOT NULL,
  lot_id text,
  units integer NOT NULL CHECK (units > 0),
  PRIMARY KEY (bakery_id, business_date, sale_id, lot_id),
  FOREIGN KEY (bakery_id, business_date, sale_id) REFERENCES sale_entries,
  FOREIGN KEY (bakery_id, business_date, product_code, lot_id) REFERENCES bread_lots
);

ALTER TABLE products ALTER COLUMN units_per_tray DROP NOT NULL;
ALTER TABLE materials ALTER COLUMN cost_per_kg_idr DROP NOT NULL;
ALTER TABLE material_stock_adjustments ADD COLUMN IF NOT EXISTS business_date date;
-- The price of this one purchase. Corrections and bakeries without prices leave it empty.
ALTER TABLE material_stock_adjustments ADD COLUMN IF NOT EXISTS cost_per_kg_idr integer CHECK (cost_per_kg_idr >= 0);

CREATE TABLE IF NOT EXISTS production_shifts (
  bakery_id text,
  business_date date,
  shift_number integer CHECK (shift_number > 0),
  opened_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0,
  ended_at timestamptz,
  ending text CHECK (ending IN ('handover', 'closing')),
  end_request_id uuid,
  end_payload jsonb,
  PRIMARY KEY (bakery_id, business_date, shift_number),
  FOREIGN KEY (bakery_id, business_date) REFERENCES production_days,
  CHECK (num_nonnulls(ended_at, ending, end_request_id, end_payload) IN (0, 4))
);

CREATE UNIQUE INDEX IF NOT EXISTS production_shifts_one_open
  ON production_shifts (bakery_id) WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS production_entries (
  bakery_id text,
  id uuid,
  business_date date NOT NULL,
  shift_number integer NOT NULL,
  product_code text NOT NULL,
  produced_units integer NOT NULL CHECK (produced_units BETWEEN 1 AND 1000000),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bakery_id, id),
  FOREIGN KEY (bakery_id, business_date, shift_number) REFERENCES production_shifts,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);

CREATE INDEX IF NOT EXISTS production_entries_day
  ON production_entries (bakery_id, business_date, shift_number);

CREATE TABLE IF NOT EXISTS shift_stock_counts (
  bakery_id text,
  business_date date,
  shift_number integer,
  product_code text,
  physical_units integer NOT NULL CHECK (physical_units BETWEEN 0 AND 1000000),
  drying_units integer NOT NULL CHECK (drying_units BETWEEN 0 AND physical_units),
  PRIMARY KEY (bakery_id, business_date, shift_number, product_code),
  FOREIGN KEY (bakery_id, business_date, shift_number) REFERENCES production_shifts,
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);

CREATE TABLE IF NOT EXISTS daily_material_usage (
  bakery_id text,
  business_date date,
  material_code text,
  before_grams integer NOT NULL CHECK (before_grams >= 0),
  used_grams integer NOT NULL CHECK (used_grams BETWEEN 0 AND before_grams),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bakery_id, business_date, material_code),
  FOREIGN KEY (bakery_id, business_date) REFERENCES production_days,
  FOREIGN KEY (bakery_id, material_code) REFERENCES materials
);

ALTER TABLE drying_batches
  ADD COLUMN IF NOT EXISTS source_shift integer,
  ADD COLUMN IF NOT EXISTS output_packages integer CHECK (output_packages BETWEEN 0 AND 1000000),
  ADD COLUMN IF NOT EXISTS packaged_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS drying_batches_one_per_shift
  ON drying_batches (bakery_id, business_date, source_shift) WHERE source_shift IS NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'drying_batches'::regclass AND conname = 'drying_source_shift') THEN
    ALTER TABLE drying_batches ADD CONSTRAINT drying_source_shift
      FOREIGN KEY (bakery_id, business_date, source_shift) REFERENCES production_shifts;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sales_history_imports (
  bakery_id text,
  product_code text,
  business_date date,
  sold_units integer NOT NULL CHECK (sold_units BETWEEN 0 AND 1000000),
  stockout boolean NOT NULL DEFAULT false,
  unmet_units integer CHECK (unmet_units IS NULL OR (stockout AND unmet_units BETWEEN 0 AND 1000000)),
  PRIMARY KEY (bakery_id, product_code, business_date),
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);

ALTER TABLE drying_batches
  ADD COLUMN IF NOT EXISTS output_unit text CHECK (output_unit IN ('keping', 'bungkus', 'porsi')),
  ADD COLUMN IF NOT EXISTS output_units integer CHECK (output_units BETWEEN 0 AND 1000000),
  ADD COLUMN IF NOT EXISTS output_recorded_at timestamptz;

CREATE TABLE IF NOT EXISTS processed_stock_exits (
  bakery_id text,
  id uuid,
  product_code text NOT NULL,
  business_date date NOT NULL,
  units integer NOT NULL CHECK (units BETWEEN 1 AND 1000000),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bakery_id, id),
  FOREIGN KEY (bakery_id, product_code) REFERENCES products
);

ALTER TABLE processed_stock_exits
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale', 'other'));

CREATE INDEX IF NOT EXISTS processed_stock_exits_product ON processed_stock_exits (bakery_id, product_code, business_date);
