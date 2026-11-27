ALTER TABLE deployments DROP COLUMN IF EXISTS node_version;
ALTER TABLE deployments DROP COLUMN IF EXISTS framework_detected;
ALTER TABLE deployments DROP COLUMN IF EXISTS output_directory;
ALTER TABLE deployments DROP COLUMN IF EXISTS build_command;
ALTER TABLE deployments DROP COLUMN IF EXISTS install_command;
ALTER TABLE deployments DROP COLUMN IF EXISTS source_upload_id;
DROP TABLE IF EXISTS source_uploads;