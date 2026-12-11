-- Encrypted service settings survive application image replacement.
CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  encrypted_value text NOT NULL,
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
