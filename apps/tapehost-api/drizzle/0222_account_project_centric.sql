-- Account-first + project-centric deploys (idempotent).

ALTER TABLE "project" ALTER COLUMN "organizationId" DROP NOT NULL;

ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "ownerUserId" text REFERENCES "user"("id") ON DELETE CASCADE;

UPDATE "project" AS p
SET "ownerUserId" = o."owner_id"
FROM "organization" AS o
WHERE p."organizationId" = o.id
  AND p."ownerUserId" IS NULL;

UPDATE "project" AS p
SET "ownerUserId" = m."user_id"
FROM "member" AS m
WHERE p."organizationId" = m."organization_id"
  AND m."role" = 'owner'
  AND p."ownerUserId" IS NULL;

ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "appName" text NOT NULL DEFAULT '';
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "refreshToken" text;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "sourceType" "sourceType" DEFAULT 'github' NOT NULL;
-- Use a label from 0000 CREATE TYPE buildType: Drizzle runs all pending migrations in one
-- transaction, so 'static' (added in 0028) cannot be used as DEFAULT in the same run (55P04).
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "buildType" "buildType" DEFAULT 'nixpacks' NOT NULL;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "buildPath" text DEFAULT '/';
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "owner" text;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "repository" text;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "branch" text;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "githubId" text REFERENCES "github"("githubId") ON DELETE SET NULL;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "autoDeploy" boolean DEFAULT true NOT NULL;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "enableSubmodules" boolean DEFAULT false NOT NULL;
ALTER TABLE "project" ADD COLUMN IF NOT EXISTS "deployStatus" "applicationStatus" DEFAULT 'idle' NOT NULL;

UPDATE "project"
SET "appName" = 'app-' || substr(md5("projectId"::text), 1, 12)
WHERE "appName" IS NULL OR "appName" = '';

ALTER TABLE "deployment" ADD COLUMN IF NOT EXISTS "projectId" text REFERENCES "project"("projectId") ON DELETE CASCADE;