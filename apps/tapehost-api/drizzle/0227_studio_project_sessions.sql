ALTER TYPE "sourceType" ADD VALUE IF NOT EXISTS 'studio';

CREATE TABLE IF NOT EXISTS "studio_session" (
	"project_id" text PRIMARY KEY NOT NULL REFERENCES "project"("projectId") ON DELETE CASCADE,
	"organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
	"created_by_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "studio_session_org_idx" ON "studio_session" ("organization_id");

ALTER TABLE "studio_vercel_sandbox"
	ADD COLUMN IF NOT EXISTS "project_id" text REFERENCES "project"("projectId") ON DELETE CASCADE;

DROP INDEX IF EXISTS "studio_vercel_sandbox_user_org_idx";

CREATE UNIQUE INDEX IF NOT EXISTS "studio_vercel_sandbox_project_idx"
	ON "studio_vercel_sandbox" ("project_id")
	WHERE "project_id" IS NOT NULL;