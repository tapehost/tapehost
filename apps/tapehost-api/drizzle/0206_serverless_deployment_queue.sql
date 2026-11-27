ALTER TYPE "public"."deploymentStatus" ADD VALUE IF NOT EXISTS 'queued';--> statement-breakpoint
DO $$ BEGIN
 CREATE TYPE "public"."deploymentQueueStatus" AS ENUM('queued', 'claimed', 'done', 'failed');
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "deployment_queue" (
	"queueId" text PRIMARY KEY NOT NULL,
	"status" "deploymentQueueStatus" DEFAULT 'queued' NOT NULL,
	"payload" text NOT NULL,
	"deploymentId" text NOT NULL,
	"partitionKey" text NOT NULL,
	"createdAt" text NOT NULL,
	"claimedAt" text,
	"leaseExpiresAt" text,
	"workerId" text,
	"attempt" integer DEFAULT 0 NOT NULL,
	"lastError" text
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "deployment_queue" ADD CONSTRAINT "deployment_queue_deploymentId_deployment_deploymentId_fk" FOREIGN KEY ("deploymentId") REFERENCES "public"."deployment"("deploymentId") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;