CREATE TABLE IF NOT EXISTS creation_module_steps (
 project_id uuid NOT NULL REFERENCES creation_projects(id),
 job_id uuid NOT NULL REFERENCES creation_jobs(id),
 input_hash text NOT NULL,
 step_key text NOT NULL,
 status text NOT NULL CHECK (status IN ('generating','repairing','passed','failed')),
 output jsonb NOT NULL DEFAULT '{}',
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,input_hash,step_key)
);
CREATE INDEX IF NOT EXISTS creation_module_steps_job ON creation_module_steps(job_id,updated_at);
