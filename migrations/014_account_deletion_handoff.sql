-- Keep historical moderation/publication records while removing the deleted
-- account's personal identity from those records.
ALTER TABLE asset_publication_records ALTER COLUMN reviewer_id DROP NOT NULL;
ALTER TABLE collection_publications ALTER COLUMN reviewer_id DROP NOT NULL;
ALTER TABLE community_featured ALTER COLUMN selected_by DROP NOT NULL;
ALTER TABLE content_reports ALTER COLUMN reporter_id DROP NOT NULL;
