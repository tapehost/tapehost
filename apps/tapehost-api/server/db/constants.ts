import fs from "node:fs";
import {
	IS_SERVERLESS,
	requireDatabaseUrlInServerless,
} from "../runtime/serverless";

requireDatabaseUrlInServerless();

export const {
	DATABASE_URL,
	POSTGRES_PASSWORD_FILE,
	POSTGRES_USER = "tapehost",
	POSTGRES_DB = "tapehost",
	POSTGRES_HOST = "tapehost-postgres",
	POSTGRES_PORT = "5432",
} = process.env;

export function readSecret(path: string): string {
	try {
		return fs.readFileSync(path, "utf8").trim();
	} catch {
		throw new Error(`Cannot read secret at ${path}`);
	}
}
export let dbUrl: string;
if (DATABASE_URL) {
	// Compatibilidad legacy / overrides
	dbUrl = DATABASE_URL;
} else if (POSTGRES_PASSWORD_FILE) {
	const password = readSecret(POSTGRES_PASSWORD_FILE);
	dbUrl = `postgres://${POSTGRES_USER}:${encodeURIComponent(
		password,
	)}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}`;
} else if (IS_SERVERLESS) {
	throw new Error(
		"DATABASE_URL is required when TAPEHOST_RUNTIME=serverless",
	);
} else if (process.env.NODE_ENV === "test") {
	dbUrl =
		"postgres://tapehost:amukds4wi9001583845717ad2@localhost:5432/tapehost";
} else {
	if (process.env.NODE_ENV !== "test") {
		console.warn(`
		⚠️  [DEPRECATED DATABASE CONFIG]
		You are using the legacy hardcoded database credentials.
		This mode WILL BE REMOVED in a future release.
		
		Please migrate to Docker Secrets using POSTGRES_PASSWORD_FILE.
		`);
	}

	if (process.env.NODE_ENV === "production") {
		dbUrl =
			"postgres://tapehost:amukds4wi9001583845717ad2@tapehost-postgres:5432/tapehost";
	} else {
		dbUrl =
			"postgres://tapehost:amukds4wi9001583845717ad2@localhost:5432/tapehost";
	}
}
