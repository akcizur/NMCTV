-- Cached channels per provider source. Stream URLs are always encrypted.
ALTER TABLE media_sources
  ADD COLUMN IF NOT EXISTS last_sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (last_sync_status IN ('pending', 'success', 'failed')),
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS channel_count INTEGER NOT NULL DEFAULT 0
    CHECK (channel_count >= 0);

CREATE TABLE IF NOT EXISTS media_source_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES media_sources(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  group_title TEXT NOT NULL DEFAULT 'Uncategorised',
  stream_url_ciphertext TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);

CREATE INDEX IF NOT EXISTS media_source_channels_source_group_title_idx
  ON media_source_channels(source_id, group_title, title);
