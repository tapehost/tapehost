DROP INDEX IF EXISTS idx_deployments_container_address;
ALTER TABLE deployments DROP COLUMN IF EXISTS published_at;
ALTER TABLE deployments DROP COLUMN IF EXISTS verification_status;