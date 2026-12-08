ALTER TABLE learning_sessions ADD COLUMN cancelled_at timestamptz;
ALTER TABLE learning_sessions ADD COLUMN revision integer NOT NULL DEFAULT 0;
ALTER TABLE learning_sessions ADD COLUMN last_activity_at timestamptz;
ALTER TABLE learning_sessions ADD COLUMN last_heartbeat_at timestamptz;
ALTER TABLE learning_sessions ADD COLUMN active_seconds double precision;
ALTER TABLE learning_sessions ADD COLUMN time_source text;
ALTER TABLE learning_sessions ADD COLUMN writer_id text;
ALTER TABLE learning_sessions ADD COLUMN writer_lease_expires_at timestamptz;
ALTER TABLE learning_sessions ADD COLUMN heartbeat_visible boolean NOT NULL DEFAULT false;
ALTER TABLE sessions ADD COLUMN grant_scope text NOT NULL DEFAULT 'full';
ALTER TABLE sessions ADD COLUMN report_session_id uuid REFERENCES learning_sessions(id);
CREATE TABLE learning_heartbeats(
  session_id uuid NOT NULL REFERENCES learning_sessions(id),
  heartbeat_key text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id,heartbeat_key)
);
-- 无历史时间回填：NULL 明确表示无法按新口径核实。
CREATE INDEX integration_task_subject_lookup ON integration_task_links(client_id,external_subject,external_course_id,external_task_id);
CREATE TABLE integration_access_revocations(
  client_id text NOT NULL REFERENCES integration_clients(id),
  external_subject text NOT NULL,
  external_course_id text NOT NULL,
  revoked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(client_id,external_subject,external_course_id)
);
