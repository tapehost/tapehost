ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "primary_wallet_address" text;

CREATE UNIQUE INDEX IF NOT EXISTS "user_primary_wallet_address_unique"
	ON "user" ("primary_wallet_address")
	WHERE "primary_wallet_address" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "wallet_auth_challenge" (
	"id" text PRIMARY KEY NOT NULL,
	"nonce" text NOT NULL,
	"wallet_address" text NOT NULL,
	"chain_id" integer NOT NULL,
	"domain" text NOT NULL,
	"uri" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"request_ip" text
);

CREATE INDEX IF NOT EXISTS "wallet_auth_challenge_nonce_idx"
	ON "wallet_auth_challenge" ("nonce");

CREATE INDEX IF NOT EXISTS "wallet_auth_challenge_expires_at_idx"
	ON "wallet_auth_challenge" ("expires_at");

CREATE INDEX IF NOT EXISTS "wallet_auth_challenge_wallet_address_idx"
	ON "wallet_auth_challenge" ("wallet_address");