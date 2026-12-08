CREATE TABLE IF NOT EXISTS cover_images (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  image_data bytea NOT NULL CHECK(octet_length(image_data) <= 524288),
  mime_type text NOT NULL DEFAULT 'image/webp' CHECK(mime_type='image/webp'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cover_images_owner_created ON cover_images(owner_id,created_at);
