CREATE TABLE IF NOT EXISTS "studio_vercel_sandbox" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
	"vercel_sandbox_id" text NOT NULL,
	"preview_url" text NOT NULL,
	"provider" text NOT NULL DEFAULT 'vercel',
	"status" text NOT NULL DEFAULT 'running',
	"last_activity_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "studio_vercel_sandbox_user_org_idx"
	ON "studio_vercel_sandbox" ("user_id", "organization_id");