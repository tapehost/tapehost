CREATE TABLE IF NOT EXISTS "studio_execution" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "studio_session"("project_id") ON DELETE CASCADE,
	"chat_id" text NOT NULL REFERENCES "studio_chat"("id") ON DELETE CASCADE,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text NOT NULL DEFAULT 'queued',
	"phase" text NOT NULL DEFAULT 'queued',
	"prompt" text NOT NULL,
	"is_edit" boolean NOT NULL DEFAULT false,
	"assistant_message_id" text NOT NULL,
	"checkpoint" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"result" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "studio_execution_chat_idx" ON "studio_execution" ("chat_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "studio_execution_status_idx" ON "studio_execution" ("status", "updated_at");

CREATE TABLE IF NOT EXISTS "studio_execution_event" (
	"id" text PRIMARY KEY NOT NULL,
	"execution_id" text NOT NULL REFERENCES "studio_execution"("id") ON DELETE CASCADE,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "studio_execution_event_seq_idx" ON "studio_execution_event" ("execution_id", "seq");