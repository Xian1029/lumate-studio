CREATE TABLE IF NOT EXISTS publication_matching_jobs (
 asset_id uuid PRIMARY KEY REFERENCES assets(id),
 asset_version integer NOT NULL,
 status text NOT NULL DEFAULT 'pending',
 attempts integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 result jsonb NOT NULL DEFAULT '{}',
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION queue_publication_matching() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='published' AND NEW.deleted_at IS NULL THEN
 INSERT INTO publication_matching_jobs(asset_id,asset_version) VALUES(NEW.id,NEW.current_version)
 ON CONFLICT(asset_id) DO UPDATE SET asset_version=EXCLUDED.asset_version,status='pending',attempts=0,next_attempt_at=now(),updated_at=now();
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asset_publication_matching ON assets;
CREATE TRIGGER asset_publication_matching AFTER INSERT OR UPDATE OF status,current_version,knowledge_point_ids ON assets FOR EACH ROW EXECUTE FUNCTION queue_publication_matching();
INSERT INTO publication_matching_jobs(asset_id,asset_version) SELECT id,current_version FROM assets WHERE status='published' AND deleted_at IS NULL ON CONFLICT DO NOTHING;
