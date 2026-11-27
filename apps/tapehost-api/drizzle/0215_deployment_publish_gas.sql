DO $$ BEGIN
 CREATE TYPE "public"."deployment_publish_gas_phase" AS ENUM('preflight', 'pre_submit', 'completed', 'failed_partial');
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "deployment_publish_gas" (
	"id" text PRIMARY KEY NOT NULL,
	"application_id" text NOT NULL,
	"deployment_id" text,
	"customer_user_id" text NOT NULL,
	"phase" "deployment_publish_gas_phase" NOT NULL,
	"estimate_digest" text,
	"plan_json" jsonb,
	"estimated_min_wei" text,
	"recommended_wei" text,
	"balance_before_wei" text,
	"actual_gas_wei" text,
	"remaining_balance_wei" text,
	"tx_hashes" text[],
	"failure_reason" text,
	"acknowledged_risk" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "deployment_publish_gas_app_idx" ON "deployment_publish_gas" USING btree ("application_id");
CREATE INDEX IF NOT EXISTS "deployment_publish_gas_dep_idx" ON "deployment_publish_gas" USING btree ("deployment_id");