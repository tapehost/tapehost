-- Org-first tenancy: every project belongs to an organization (requires db reset or no null rows).

DELETE FROM "project" WHERE "organizationId" IS NULL;

ALTER TABLE "project" ALTER COLUMN "organizationId" SET NOT NULL;