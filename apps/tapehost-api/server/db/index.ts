import { and, eq } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { IS_SERVERLESS } from "../runtime/serverless";
import { dbUrl } from "./constants";
import { postgresOptionsForUrl } from "./postgres-connect";
import * as schema from "./schema";

export { and, eq };
export * from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

// Este módulo se evalúa varias veces por proceso (copias duplicadas por
// esbuild y los chunks de Next); el cache en globalThis garantiza un solo
// pool de conexiones por proceso.
const globalForDb = globalThis as unknown as {
	db?: Database;
};

if (!globalForDb.db) {
	// Batched tRPC + Neon: a single connection serializes parallel handlers.
	const serverlessPool = IS_SERVERLESS
		? {
				prepare: false,
				max: dbUrl.includes("pooler") ? 10 : 4,
				idle_timeout: 20,
			}
		: {};
	const client = postgres(dbUrl, postgresOptionsForUrl(dbUrl, serverlessPool));
	globalForDb.db = drizzle(client, {
		schema,
	});
}

export const db: Database = globalForDb.db;

export { dbUrl };
