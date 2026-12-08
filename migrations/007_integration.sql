-- 第六阶段只扩展 Studio 数据库；保留已有知识点映射数据。
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS mapping_id uuid;
UPDATE external_knowledge_mappings SET mapping_id=gen_random_uuid() WHERE mapping_id IS NULL;
ALTER TABLE external_knowledge_mappings ALTER COLUMN mapping_id SET NOT NULL;
ALTER TABLE external_knowledge_mappings DROP CONSTRAINT IF EXISTS external_knowledge_mappings_pkey;
ALTER TABLE external_knowledge_mappings ADD PRIMARY KEY(mapping_id);
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS external_course_id text NOT NULL DEFAULT '';
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS external_chapter_id text NOT NULL DEFAULT '';
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS mapping_type text NOT NULL DEFAULT 'manual';
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS mapping_status text NOT NULL DEFAULT 'pending';
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE external_knowledge_mappings ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS external_mapping_unique ON external_knowledge_mappings(external_platform,external_course_id,external_chapter_id,external_knowledge_point_id,local_knowledge_point_id);
CREATE INDEX IF NOT EXISTS external_mapping_lookup ON external_knowledge_mappings(external_platform,external_course_id,external_knowledge_point_id,mapping_status);

CREATE TABLE IF NOT EXISTS integration_clients(
  id text PRIMARY KEY,
  name text NOT NULL,
  secret_hash text NOT NULL,
  secret_suffix text NOT NULL,
  origin text NOT NULL,
  webhook_url text NOT NULL,
  return_urls text[] NOT NULL DEFAULT '{}',
  scopes text[] NOT NULL DEFAULT '{assets:read,launch:create,results:receive}',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS external_identity_links(
  id uuid PRIMARY KEY,
  provider_id text NOT NULL REFERENCES integration_clients(id),
  external_subject text NOT NULL,
  studio_user_id uuid NOT NULL REFERENCES users(id),
  link_status text NOT NULL DEFAULT 'active' CHECK(link_status IN ('active','revoked')),
  linked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_id,external_subject)
);
CREATE TABLE IF NOT EXISTS integration_launch_codes(
  code_hash text PRIMARY KEY,
  client_id text NOT NULL REFERENCES integration_clients(id),
  context jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS integration_task_links(
  studio_session_id uuid PRIMARY KEY REFERENCES learning_sessions(id),
  client_id text NOT NULL REFERENCES integration_clients(id),
  external_subject text NOT NULL,
  external_course_id text NOT NULL,
  external_chapter_id text NOT NULL DEFAULT '',
  external_knowledge_point_id text NOT NULL,
  external_task_id text NOT NULL,
  return_target text NOT NULL,
  task_status text NOT NULL DEFAULT 'learning' CHECK(task_status IN ('learning','submitted','completed','pending_sync','synced','sync_failed')),
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS outbound_integration_events(
  id uuid PRIMARY KEY,
  event_version integer NOT NULL DEFAULT 1,
  studio_session_id uuid NOT NULL UNIQUE REFERENCES learning_sessions(id),
  client_id text NOT NULL REFERENCES integration_clients(id),
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','delivered','failed','dead')),
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_expires_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_events_due ON outbound_integration_events(status,next_attempt_at);
CREATE TABLE IF NOT EXISTS integration_deliveries(
  id uuid PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES outbound_integration_events(id),
  attempt_number integer NOT NULL,
  status text NOT NULL CHECK(status IN ('delivered','failed')),
  response_status integer,
  error_code text,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id,attempt_number)
);
