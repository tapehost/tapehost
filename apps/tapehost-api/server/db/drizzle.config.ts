import { resolve } from "node:path";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { resolveDrizzleDatabaseUrl } from "./drizzle-url";

config({ path: resolve(__dirname, "../../.env") });

const appUrl = process.env.DATABASE_URL;
if (!appUrl?.trim()) {
	throw new Error("DATABASE_URL is required in apps/tapehost-api/.env");
}

const url = resolveDrizzleDatabaseUrl(appUrl);

export default defineConfig({
	schema: "./server/db/schema/index.ts",
	dialect: "postgresql",
	dbCredentials: { url },
	out: "drizzle",
});