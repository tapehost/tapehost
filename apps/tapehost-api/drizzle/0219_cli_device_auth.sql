CREATE TYPE "cliDeviceStatus" AS ENUM ('pending', 'completed', 'expired');

CREATE TABLE IF NOT EXISTS "cli_device_auth" (
	"id" text PRIMARY KEY NOT NULL,
	"codeHash" text NOT NULL UNIQUE,
	"status" "cliDeviceStatus" DEFAULT 'pending' NOT NULL,
	"userId" text,
	"organizationId" text,
	"apiKey" text,
	"expiresAt" text NOT NULL,
	"consumedAt" text,
	"createdAt" text NOT NULL
);