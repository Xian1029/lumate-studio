ALTER TABLE creation_jobs ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id);
ALTER TABLE creation_jobs ADD COLUMN IF NOT EXISTS requested_operation text NOT NULL DEFAULT 'generate_interactive_asset';
ALTER TABLE creation_jobs ADD COLUMN IF NOT EXISTS input_version integer;
ALTER TABLE creation_jobs ADD COLUMN IF NOT EXISTS worker_id uuid;
ALTER TABLE creation_jobs ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz;
UPDATE creation_jobs j SET user_id=p.owner_id FROM creation_projects p WHERE j.project_id=p.id AND j.user_id IS NULL;
CREATE INDEX IF NOT EXISTS creation_jobs_queue_idx ON creation_jobs(status,created_at) WHERE status='QUEUED';
