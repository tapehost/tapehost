CREATE TABLE IF NOT EXISTS "operator_wallet_lifecycle_event" (
	"id" text PRIMARY KEY NOT NULL,
	"operator_wallet_id" text REFERENCES "operator_wallet"("id") ON DELETE CASCADE,
	"customer_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"event_type" text NOT NULL,
	"actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
	"detail" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "operator_wallet_lifecycle_event_wallet_id_idx"
	ON "operator_wallet_lifecycle_event" ("operator_wallet_id");

CREATE INDEX IF NOT EXISTS "operator_wallet_lifecycle_event_customer_user_id_idx"
	ON "operator_wallet_lifecycle_event" ("customer_user_id");

CREATE INDEX IF NOT EXISTS "operator_wallet_lifecycle_event_created_at_idx"
	ON "operator_wallet_lifecycle_event" ("created_at");