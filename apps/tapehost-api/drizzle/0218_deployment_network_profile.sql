ALTER TABLE "deployment" ADD COLUMN IF NOT EXISTS "targetNetworkProfile" text;
ALTER TABLE "deployment" ADD COLUMN IF NOT EXISTS "sourceCommitSha" text;
ALTER TABLE "deployment" ADD COLUMN IF NOT EXISTS "sourceCommitMessage" text;

UPDATE "deployment"
SET "targetNetworkProfile" = COALESCE("dewebPublish"->>'networkProfile', "dewebPublish"->>'profile')
WHERE "targetNetworkProfile" IS NULL
  AND "dewebPublish" IS NOT NULL
  AND COALESCE("dewebPublish"->>'networkProfile', "dewebPublish"->>'profile') IS NOT NULL;