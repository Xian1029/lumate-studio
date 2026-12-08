CREATE TABLE IF NOT EXISTS asset_permissions (
  asset_id uuid PRIMARY KEY REFERENCES assets(id),
  allow_remix boolean NOT NULL DEFAULT false,
  allow_download boolean NOT NULL DEFAULT false,
  attribution_required boolean NOT NULL DEFAULT true,
  content_license text NOT NULL DEFAULT 'all_rights_reserved' CHECK (content_license IN ('all_rights_reserved','original_authorized','cc_by_4_0','cc_by_sa_4_0','cc0')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT allow_remix OR content_license <> 'all_rights_reserved')
);
CREATE TABLE IF NOT EXISTS asset_favorites (
  user_id uuid NOT NULL REFERENCES users(id),
  asset_id uuid NOT NULL REFERENCES assets(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,asset_id)
);
CREATE INDEX IF NOT EXISTS asset_favorites_asset_idx ON asset_favorites(asset_id);
CREATE TABLE IF NOT EXISTS asset_views (
  user_id uuid NOT NULL REFERENCES users(id),
  asset_id uuid NOT NULL REFERENCES assets(id),
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,asset_id)
);
CREATE TABLE IF NOT EXISTS content_collections (
  id uuid PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  cover text NOT NULL DEFAULT 'solar',
  subject text NOT NULL,
  grade text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','UNDER_REVIEW','PUBLISHED','REJECTED','WITHDRAWN')),
  revision integer NOT NULL DEFAULT 1,
  published_revision integer,
  published_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS collection_items (
  collection_id uuid NOT NULL REFERENCES content_collections(id),
  asset_id uuid NOT NULL REFERENCES assets(id),
  position integer NOT NULL CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection_id,asset_id)
);
CREATE INDEX IF NOT EXISTS collection_items_order_idx ON collection_items(collection_id,position);
CREATE TABLE IF NOT EXISTS collection_publications (
  collection_id uuid NOT NULL REFERENCES content_collections(id),
  revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection_id,revision)
);
ALTER TABLE content_reviews ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE content_reviews ADD COLUMN IF NOT EXISTS collection_id uuid REFERENCES content_collections(id);
ALTER TABLE content_reviews ADD CONSTRAINT content_reviews_one_target CHECK (num_nonnulls(project_id,collection_id)=1);
CREATE TABLE IF NOT EXISTS asset_remix_relations (
  derived_project_id uuid PRIMARY KEY REFERENCES creation_projects(id),
  original_asset_id uuid NOT NULL,
  original_version integer NOT NULL,
  original_creator_id uuid REFERENCES users(id),
  attribution text NOT NULL,
  content_license text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (original_asset_id,original_version) REFERENCES asset_versions(asset_id,version)
);
CREATE INDEX IF NOT EXISTS asset_remix_source_idx ON asset_remix_relations(original_asset_id);
CREATE TABLE IF NOT EXISTS community_featured (
  asset_id uuid PRIMARY KEY REFERENCES assets(id),
  rank integer NOT NULL DEFAULT 100,
  selected_by uuid NOT NULL REFERENCES users(id),
  selected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS content_reports (
  id uuid PRIMARY KEY,
  asset_id uuid NOT NULL REFERENCES assets(id),
  reporter_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','DISMISSED')),
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id,reporter_id)
);
CREATE TABLE IF NOT EXISTS knowledge_points (
  id uuid PRIMARY KEY,
  subject text NOT NULL,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject,label)
);
CREATE TABLE IF NOT EXISTS asset_knowledge_links (
  asset_id uuid NOT NULL REFERENCES assets(id),
  knowledge_point_id uuid NOT NULL REFERENCES knowledge_points(id),
  PRIMARY KEY (asset_id,knowledge_point_id)
);
CREATE INDEX IF NOT EXISTS asset_knowledge_point_idx ON asset_knowledge_links(knowledge_point_id);
CREATE TABLE IF NOT EXISTS external_knowledge_mappings (
  external_platform text NOT NULL,
  external_knowledge_point_id text NOT NULL,
  local_knowledge_point_id uuid NOT NULL REFERENCES knowledge_points(id),
  PRIMARY KEY (external_platform,external_knowledge_point_id)
);
INSERT INTO knowledge_points(id,subject,label)
SELECT ('00000000-0000-4000-8000-' || substr(md5(a.subject || ':' || k.label),1,12))::uuid,a.subject,k.label
FROM assets a CROSS JOIN LATERAL unnest(a.knowledge_point_ids) AS k(label)
ON CONFLICT (subject,label) DO NOTHING;
INSERT INTO asset_knowledge_links(asset_id,knowledge_point_id)
SELECT a.id,k.id FROM assets a JOIN knowledge_points k ON k.subject=a.subject AND k.label=ANY(a.knowledge_point_ids)
ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION sync_asset_knowledge_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM asset_knowledge_links WHERE asset_id=NEW.id;
  INSERT INTO knowledge_points(id,subject,label)
  SELECT ('00000000-0000-4000-8000-' || substr(md5(NEW.subject || ':' || label),1,12))::uuid,NEW.subject,label
  FROM unnest(NEW.knowledge_point_ids) AS label
  ON CONFLICT (subject,label) DO NOTHING;
  INSERT INTO asset_knowledge_links(asset_id,knowledge_point_id)
  SELECT NEW.id,k.id FROM knowledge_points k
  WHERE k.subject=NEW.subject AND k.label=ANY(NEW.knowledge_point_ids)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER assets_sync_knowledge AFTER INSERT OR UPDATE OF subject,knowledge_point_ids ON assets
FOR EACH ROW EXECUTE FUNCTION sync_asset_knowledge_links();
