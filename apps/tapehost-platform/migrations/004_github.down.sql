ALTER TABLE deployments DROP COLUMN IF EXISTS source_commit_sha;
ALTER TABLE deployments DROP COLUMN IF EXISTS source_kind;

ALTER TABLE projects
    DROP COLUMN IF EXISTS default_chain_id,
    DROP COLUMN IF EXISTS default_network_profile,
    DROP COLUMN IF EXISTS github_last_commit_sha,
    DROP COLUMN IF EXISTS github_auto_deploy,
    DROP COLUMN IF EXISTS github_node_version,
    DROP COLUMN IF EXISTS github_output_directory,
    DROP COLUMN IF EXISTS github_build_command,
    DROP COLUMN IF EXISTS github_install_command,
    DROP COLUMN IF EXISTS github_root_directory,
    DROP COLUMN IF EXISTS github_branch,
    DROP COLUMN IF EXISTS github_repo_id,
    DROP COLUMN IF EXISTS github_repo_name,
    DROP COLUMN IF EXISTS github_repo_owner,
    DROP COLUMN IF EXISTS github_installation_id;

DROP TABLE IF EXISTS github_webhook_deliveries;
DROP TABLE IF EXISTS github_installations;