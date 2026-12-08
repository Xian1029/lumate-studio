CREATE TABLE IF NOT EXISTS animation_video_jobs (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES users(id),
 parent_id uuid REFERENCES animation_video_jobs(id),
 prompt text NOT NULL,
 edit_instruction text,
 status text NOT NULL CHECK(status IN ('QUEUED','PLANNING','RENDERING','SUCCEEDED','FAILED','CANCELLED')),
 progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 attempts integer NOT NULL DEFAULT 0,
 spec jsonb,
 error text,
 video_path text,
 audio_ready boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS animation_video_jobs_owner_created_idx ON animation_video_jobs(owner_id,created_at DESC);
