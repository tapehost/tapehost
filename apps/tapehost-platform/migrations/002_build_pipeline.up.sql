CREATE TABLE source_uploads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    storage_ref TEXT NOT NULL,
    original_name TEXT NOT NULL DEFAULT '',
    size_bytes BIGINT NOT NULL,
    sha256 TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_source_uploads_project_id ON source_uploads (project_id);

ALTER TABLE deployments
    ADD COLUMN source_upload_id UUID REFERENCES source_uploads (id),
    ADD COLUMN install_command TEXT,
    ADD COLUMN build_command TEXT,
    ADD COLUMN output_directory TEXT NOT NULL DEFAULT 'dist',
    ADD COLUMN framework_detected TEXT,
    ADD COLUMN node_version TEXT;
