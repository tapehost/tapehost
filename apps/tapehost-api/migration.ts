import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(here, "../../.env.deploy.local") });
config({ path: path.join(here, ".env") });

import { dbUrl } from "@tapehost/server/db";
import { resolveDrizzleDatabaseUrl } from "@tapehost/server/db/drizzle-url";
import { postgresOptionsForUrl } from "@tapehost/server/db/postgres-connect";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const migrateUrl = resolveDrizzleDatabaseUrl(dbUrl);
const sql = postgres(migrateUrl, postgresOptionsForUrl(migrateUrl, { max: 1 }));
const db = drizzle(sql);

await migrate(db, { migrationsFolder: "drizzle" })
	.then(() => {
		console.log("Migration complete");
		sql.end();
	})
	.catch((error) => {
		console.log("Migration failed", error);
	})
	.finally(() => {
		sql.end();
	});
