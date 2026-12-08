ALTER TABLE content_reviews
  ADD COLUMN IF NOT EXISTS creator_response text;
