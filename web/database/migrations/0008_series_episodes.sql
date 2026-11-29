-- On-demand Xtream series seasons and episode catalogue.
-- Episode stream addresses remain encrypted in media_item_secrets.

ALTER TABLE media_items
  ADD COLUMN IF NOT EXISTS parent_media_item_id UUID REFERENCES media_items(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS season_number INTEGER,
  ADD COLUMN IF NOT EXISTS episode_number NUMERIC(8, 2),
  ADD COLUMN IF NOT EXISTS season_name TEXT,
  ADD COLUMN IF NOT EXISTS duration_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS episodes_last_sync_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS episodes_last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS episodes_sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (episodes_sync_status IN ('pending', 'success', 'failed')),
  ADD COLUMN IF NOT EXISTS episodes_sync_error TEXT;

ALTER TABLE media_items
  ADD CONSTRAINT media_items_parent_not_self_check
    CHECK (parent_media_item_id IS NULL OR parent_media_item_id <> id),
  ADD CONSTRAINT media_items_episode_position_check
    CHECK (
      (season_number IS NULL OR season_number BETWEEN 0 AND 1000)
      AND (episode_number IS NULL OR episode_number BETWEEN 0 AND 99999)
      AND (duration_seconds IS NULL OR duration_seconds BETWEEN 0 AND 86400)
    );

CREATE INDEX IF NOT EXISTS media_items_parent_episode_order_idx
  ON media_items(parent_media_item_id, season_number, episode_number, title)
  WHERE parent_media_item_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS media_items_episode_source_idx
  ON media_items(source_id, parent_media_item_id, is_available)
  WHERE media_type = 'episode';
