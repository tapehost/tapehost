ALTER TABLE "wallet_auth_challenge"
	ADD COLUMN IF NOT EXISTS "purpose" text NOT NULL DEFAULT 'login';

ALTER TABLE "wallet_auth_challenge"
	ADD COLUMN IF NOT EXISTS "link_user_id" text REFERENCES "user"("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS "wallet_auth_challenge_link_user_id_idx"
	ON "wallet_auth_challenge" ("link_user_id");