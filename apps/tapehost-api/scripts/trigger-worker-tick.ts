import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "..", ".env") });

const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
const port = process.env.TAPEHOST_API_PORT ?? "4000";
if (!token) {
	console.error("DEPLOYMENT_WORKER_TOKEN not set");
	process.exit(1);
}

const res = await fetch(
	`http://127.0.0.1:${port}/internal/deployment-worker/tick`,
	{
		method: "POST",
		headers: { Authorization: `Bearer ${token}` },
	},
);
const body = await res.text();
console.log(res.status, body);