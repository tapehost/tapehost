CREATE TABLE IF NOT EXISTS "operator_signing_receipt" (
	"id" text PRIMARY KEY NOT NULL,
	"queue_id" text NOT NULL,
	"deployment_id" text NOT NULL,
	"request_digest" text NOT NULL,
	"customer_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"operator_wallet_id" text NOT NULL REFERENCES "operator_wallet"("id") ON DELETE CASCADE,
	"operation_type" text NOT NULL,
	"signed_transaction" text NOT NULL,
	"signer_address" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "operator_signing_receipt_digest_uidx"
	ON "operator_signing_receipt" ("request_digest");

CREATE INDEX IF NOT EXISTS "operator_signing_receipt_queue_id_idx"
	ON "operator_signing_receipt" ("queue_id");

CREATE INDEX IF NOT EXISTS "operator_signing_receipt_customer_user_id_idx"
	ON "operator_signing_receipt" ("customer_user_id");