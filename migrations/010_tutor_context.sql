-- Conversation clearing does not alter learning revision, evaluation, or hint quotas.
ALTER TABLE learning_sessions ADD COLUMN IF NOT EXISTS tutor_epoch integer NOT NULL DEFAULT 0;
ALTER TABLE tutor_messages ADD COLUMN IF NOT EXISTS context jsonb;
