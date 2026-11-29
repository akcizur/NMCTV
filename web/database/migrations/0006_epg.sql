-- XMLTV programme guide cache and provider channel identifiers.
ALTER TABLE media_source_channels
  ADD COLUMN IF NOT EXISTS tvg_id TEXT;

CREATE INDEX IF NOT EXISTS media_source_channels_source_tvg_id_idx
  ON media_source_channels(source_id, tvg_id)
  WHERE tvg_id IS NOT NULL AND tvg_id <> '';

ALTER TABLE media_sources
  ADD COLUMN IF NOT EXISTS epg_last_sync_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS epg_last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS epg_last_sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (epg_last_sync_status IN ('pending', 'success', 'failed')),
  ADD COLUMN IF NOT EXISTS epg_last_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS programme_count INTEGER NOT NULL DEFAULT 0
    CHECK (programme_count >= 0);

CREATE TABLE IF NOT EXISTS media_source_programmes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES media_sources(id) ON DELETE CASCADE,
  epg_channel_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  description TEXT NOT NULL DEFAULT '',
  category TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  UNIQUE (source_id, epg_channel_id, starts_at, ends_at, title)
);

CREATE INDEX IF NOT EXISTS media_source_programmes_source_time_idx
  ON media_source_programmes(source_id, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS media_source_programmes_source_channel_time_idx
  ON media_source_programmes(source_id, epg_channel_id, starts_at);
