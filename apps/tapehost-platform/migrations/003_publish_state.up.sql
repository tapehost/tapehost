ALTER TABLE deployments
    ADD COLUMN IF NOT EXISTS verification_status TEXT;

ALTER TABLE deployments
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

CREATE INDEX idx_deployments_container_address ON deployments (container_address)
    WHERE container_address IS NOT NULL;