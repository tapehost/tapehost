DO $$ BEGIN
 CREATE TYPE "public"."deweb_site_migration_status" AS ENUM('pending', 'in_progress', 'completed', 'failed', 'blocked');
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "deweb_site_migration" (
	"id" text PRIMARY KEY NOT NULL,
	"application_id" text NOT NULL,
	"customer_user_id" text NOT NULL,
	"operator_wallet_id" text NOT NULL,
	"chain_id" text NOT NULL,
	"processor_address" text NOT NULL,
	"token_id" text NOT NULL,
	"container_address" text NOT NULL,
	"legacy_owner_before" text,
	"holder_after" text,
	"status" "deweb_site_migration_status" DEFAULT 'pending' NOT NULL,
	"last_error" text,
	"tx_hashes" text[],
	"locked_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "deweb_site_migration_app_idx" ON "deweb_site_migration" USING btree ("application_id");
CREATE INDEX IF NOT EXISTS "deweb_site_migration_status_idx" ON "deweb_site_migration" USING btree ("status");