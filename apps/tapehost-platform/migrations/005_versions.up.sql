ALTER TABLE projects
    ADD COLUMN active_production_deployment_id UUID REFERENCES deployments (id) ON DELETE SET NULL;

ALTER TABLE deployments
    ADD COLUMN parent_deployment_id UUID REFERENCES deployments (id) ON DELETE SET NULL,
    ADD COLUMN deployment_kind TEXT NOT NULL DEFAULT 'build',
    ADD CONSTRAINT deployments_kind_check CHECK (deployment_kind IN ('build', 'redeploy', 'rollback'));

ALTER TABLE artifacts
    ADD COLUMN source_artifact_id UUID REFERENCES artifacts (id) ON DELETE SET NULL,
    ADD COLUMN retained BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN retention_expires_at TIMESTAMPTZ;

CREATE INDEX idx_projects_active_production ON projects (active_production_deployment_id);
CREATE INDEX idx_deployments_parent ON deployments (parent_deployment_id);
CREATE INDEX idx_artifacts_retained ON artifacts (retained, retention_expires_at);