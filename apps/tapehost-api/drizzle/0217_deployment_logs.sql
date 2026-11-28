CREATE TABLE IF NOT EXISTS "deployment_log" (
	"id" serial PRIMARY KEY,
	"deploymentId" text NOT NULL REFERENCES "deployment"("deploymentId") ON DELETE CASCADE,
	"seq" integer NOT NULL,
	"chunk" text NOT NULL,
	"createdAt" text NOT NULL,
	CONSTRAINT "deployment_log_deployment_seq_idx" UNIQUE ("deploymentId", "seq")
);
CREATE INDEX IF NOT EXISTS "deployment_log_deployment_seq_lookup" ON "deployment_log" ("deploymentId", "seq");
ALTER TABLE "deployment_queue" ADD COLUMN IF NOT EXISTS "dispatchedAt" text;
