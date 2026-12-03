ALTER TABLE "studio_session" ADD COLUMN IF NOT EXISTS "files" jsonb DEFAULT '{}'::jsonb NOT NULL;
