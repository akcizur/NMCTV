-- Track the start of each source sync to prevent rapid repeated provider fetches.
ALTER TABLE media_sources
  ADD COLUMN IF NOT EXISTS last_sync_started_at TIMESTAMPTZ;
