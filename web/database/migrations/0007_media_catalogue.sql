-- Source-scoped catalogue records for Xtream movies and series.
-- Keep media metadata separate from encrypted playback addresses and preserve
-- watchlist / progress references when a provider removes an item.

ALTER TABLE media_items
  DROP CONSTRAINT IF EXISTS media_items_provider_key_external_id_key;

ALTER TABLE media_items
  ADD COLUMN IF NOT EXISTS source_id UUID REFERENCES media_sources(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS category_name TEXT,
  ADD COLUMN IF NOT EXISTS poster_url TEXT,
  ADD COLUMN IF NOT EXISTS overview TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS release_year SMALLINT,
  ADD COLUMN IF NOT EXISTS rating NUMERIC(4, 2),
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS media_items_legacy_identity_idx
  ON media_items(provider_key, external_id)
  WHERE source_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS media_items_source_identity_idx
  ON media_items(source_id, provider_key, external_id, media_type);

CREATE INDEX IF NOT EXISTS media_items_source_type_title_idx
  ON media_items(source_id, media_type, title)
  WHERE source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS media_items_available_type_title_idx
  ON media_items(media_type, title)
  WHERE is_available = true;

CREATE TABLE IF NOT EXISTS media_item_secrets (
  media_item_id UUID PRIMARY KEY REFERENCES media_items(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE media_sources
  ADD COLUMN IF NOT EXISTS catalogue_last_sync_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS catalogue_last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS catalogue_sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (catalogue_sync_status IN ('pending', 'success', 'failed')),
  ADD COLUMN IF NOT EXISTS catalogue_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS movie_count INTEGER NOT NULL DEFAULT 0
    CHECK (movie_count >= 0),
  ADD COLUMN IF NOT EXISTS series_count INTEGER NOT NULL DEFAULT 0
    CHECK (series_count >= 0);
