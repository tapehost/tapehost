-- Backfill project.ownerUserId after 0222 (org-first cutover).

UPDATE "project" AS p
SET "ownerUserId" = o."owner_id"
FROM "organization" AS o
WHERE p."organizationId" = o.id
  AND (p."ownerUserId" IS NULL OR btrim(p."ownerUserId") = '');

UPDATE "project" AS p
SET "ownerUserId" = m."user_id"
FROM "member" AS m
WHERE p."organizationId" = m."organization_id"
  AND m."role" = 'owner'
  AND (p."ownerUserId" IS NULL OR btrim(p."ownerUserId") = '');

DELETE FROM "project" WHERE "ownerUserId" IS NULL OR btrim("ownerUserId") = '';

ALTER TABLE "project" ALTER COLUMN "ownerUserId" SET NOT NULL;