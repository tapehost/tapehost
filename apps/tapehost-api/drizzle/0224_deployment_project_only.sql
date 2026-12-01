-- Serverless deploy rows must reference a project (db reset / no legacy application deploys).

DELETE FROM "deployment" WHERE "projectId" IS NULL;

ALTER TABLE "deployment" ALTER COLUMN "projectId" SET NOT NULL;