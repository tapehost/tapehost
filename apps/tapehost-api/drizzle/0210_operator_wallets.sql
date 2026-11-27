CREATE TABLE IF NOT EXISTS "operator_wallet" (
	"id" text PRIMARY KEY NOT NULL,
	"customer_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"operator_address" text NOT NULL,
	"encrypted_private_key" text NOT NULL,
	"encryption_provider" text NOT NULL,
	"encryption_key_id" text,
	"encryption_format_version" integer NOT NULL,
	"chain_id" integer NOT NULL,
	"status" text NOT NULL DEFAULT 'active',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "operator_wallet_operator_address_uidx"
	ON "operator_wallet" ("operator_address");

CREATE UNIQUE INDEX IF NOT EXISTS "operator_wallet_customer_user_id_active_uidx"
	ON "operator_wallet" ("customer_user_id")
	WHERE ("status" = 'active');

CREATE INDEX IF NOT EXISTS "operator_wallet_customer_user_id_idx"
	ON "operator_wallet" ("customer_user_id");