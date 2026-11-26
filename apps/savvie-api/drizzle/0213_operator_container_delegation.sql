CREATE TABLE IF NOT EXISTS "operator_container_delegation" (
	"id" text PRIMARY KEY NOT NULL,
	"customer_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"application_id" text NOT NULL REFERENCES "application"("applicationId") ON DELETE CASCADE,
	"nft_token_id" text NOT NULL,
	"processor_address" text NOT NULL,
	"container_address" text NOT NULL,
	"operator_address" text NOT NULL,
	"chain_id" integer NOT NULL,
	"site_registry_address" text NOT NULL,
	"holder_address" text NOT NULL,
	"grant_tx_hash" text,
	"revoke_tx_hash" text,
	"expires_at" timestamp,
	"observed_state" text NOT NULL DEFAULT 'pending',
	"last_reconciled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "operator_container_delegation_customer_idx"
	ON "operator_container_delegation" ("customer_user_id");

CREATE INDEX IF NOT EXISTS "operator_container_delegation_application_idx"
	ON "operator_container_delegation" ("application_id");

CREATE UNIQUE INDEX IF NOT EXISTS "operator_container_delegation_app_container_uidx"
	ON "operator_container_delegation" ("application_id", "container_address");