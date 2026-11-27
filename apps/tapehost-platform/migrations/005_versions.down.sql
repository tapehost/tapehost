ALTER TABLE artifacts
    DROP COLUMN IF EXISTS retention_expires_at,
    DROP COLUMN IF EXISTS retained,
    DROP COLUMN IF EXISTS source_artifact_id;

ALTER TABLE deployments
    DROP COLUMN IF EXISTS deployment_kind,
    DROP COLUMN IF EXISTS parent_deployment_id;

ALTER TABLE projects DROP COLUMN IF EXISTS active_production_deployment_id;