ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "autoDeployTestnet" boolean DEFAULT true NOT NULL;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "autoDeployMainnet" boolean DEFAULT false NOT NULL;

UPDATE "project"
SET "autoDeployTestnet" = true, "autoDeployMainnet" = false
WHERE "autoDeployTarget" = 'testnet';

UPDATE "project"
SET "autoDeployTestnet" = false, "autoDeployMainnet" = true
WHERE "autoDeployTarget" = 'mainnet';

UPDATE "project"
SET "autoDeployTestnet" = true, "autoDeployMainnet" = true
WHERE "autoDeployTarget" = 'both';

ALTER TABLE "project" DROP COLUMN IF EXISTS "autoDeployTarget";