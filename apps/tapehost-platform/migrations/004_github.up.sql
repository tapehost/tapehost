CREATE TABLE github_installations (
    installation_id BIGINT PRIMARY KEY,
    account_login TEXT NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'User',
    tapehost_user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    suspended BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_github_installations_user ON github_installations (tapehost_user_id);

CREATE TABLE github_webhook_deliveries (
    delivery_id TEXT PRIMARY KEY,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE projects
    ADD COLUMN github_installation_id BIGINT REFERENCES github_installations (installation_id) ON DELETE SET NULL,
    ADD COLUMN github_repo_owner TEXT,
    ADD COLUMN github_repo_name TEXT,
    ADD COLUMN github_repo_id BIGINT,
    ADD COLUMN github_branch TEXT,
    ADD COLUMN github_root_directory TEXT NOT NULL DEFAULT '',
    ADD COLUMN github_install_command TEXT,
    ADD COLUMN github_build_command TEXT,
    ADD COLUMN github_output_directory TEXT NOT NULL DEFAULT 'dist',
    ADD COLUMN github_node_version TEXT,
    ADD COLUMN github_auto_deploy BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN github_last_commit_sha TEXT,
    ADD COLUMN default_network_profile TEXT,
    ADD COLUMN default_chain_id BIGINT;

CREATE INDEX idx_projects_github_push ON projects (github_repo_id, github_branch)
    WHERE github_repo_id IS NOT NULL AND github_auto_deploy = true;

ALTER TABLE deployments
    ADD COLUMN source_kind TEXT NOT NULL DEFAULT 'upload',
    ADD COLUMN source_commit_sha TEXT,
    ADD CONSTRAINT deployments_source_kind_check CHECK (source_kind IN ('upload', 'github'));

CREATE INDEX idx_deployments_github_commit ON deployments (project_id, source_commit_sha)
    WHERE source_kind = 'github';