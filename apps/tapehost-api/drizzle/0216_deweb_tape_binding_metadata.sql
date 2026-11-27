-- Stage 19: dewebPublish JSONB may include DomainBinding metadata (schemaVersion 2).
-- No new columns; optional keys: networkProfile, tapeBinding.bindingStatus, tapeUrlReady, etc.
COMMENT ON COLUMN "deployment"."dewebPublish" IS 'DeWEB publish snapshot (v2: Tape URL / DomainBinding metadata in JSON)';