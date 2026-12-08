ALTER TABLE assets ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT '基础';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS knowledge_point_ids text[] NOT NULL DEFAULT '{}';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS learning_objectives text[] NOT NULL DEFAULT '{}';
ALTER TABLE assets ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE assets ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE interaction_events ADD COLUMN IF NOT EXISTS evaluated_result jsonb;
