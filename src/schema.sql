CREATE TABLE IF NOT EXISTS candidates (
  id BIGSERIAL PRIMARY KEY,
  seat_number TEXT NOT NULL UNIQUE,
  part_a_marks NUMERIC,
  part_b_marks NUMERIC,
  paper_2_marks NUMERIC,
  total_marks NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS candidate_registrations (
  id BIGSERIAL PRIMARY KEY,
  candidate_id BIGINT NOT NULL UNIQUE REFERENCES candidates(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('GEN','EWS','SEBC','SC','ST')),
  gender TEXT NOT NULL CHECK (gender IN ('Male','Female')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS paper_2_marks NUMERIC;
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS candidates_total_idx ON candidates(total_marks DESC);
CREATE INDEX IF NOT EXISTS registrations_category_gender_idx ON candidate_registrations(category, gender);
INSERT INTO app_settings(key,value) VALUES ('part_a_min', COALESCE(NULLIF(current_setting('app.part_a_min', true), ''), '32')), ('part_b_min', COALESCE(NULLIF(current_setting('app.part_b_min', true), ''), '48')) ON CONFLICT DO NOTHING;
