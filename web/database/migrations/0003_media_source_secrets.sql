-- Encrypted credentials for external media providers.
-- The encryption key is supplied through NMCTV_SECRETS_KEY and never stored in PostgreSQL.
CREATE TABLE IF NOT EXISTS media_source_secrets (
  media_source_id UUID PRIMARY KEY REFERENCES media_sources(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
