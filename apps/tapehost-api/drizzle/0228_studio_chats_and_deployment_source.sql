ALTER TABLE "deployment" ADD COLUMN IF NOT EXISTS "source" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "studio_chat" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "studio_session"("project_id") ON DELETE cascade,
	"title" text DEFAULT 'New chat' NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "studio_chat_project_idx" ON "studio_chat" ("project_id", "updated_at" DESC);
