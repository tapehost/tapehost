#!/usr/bin/env node
/**
 * Run the esbuild-produced api/index.js like Vercel (single serverless handler).
 * Loads repo .env via real dotenv *before* importing the bundle (bundle stubs dotenv).
 */
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.join(__dirname, "..");
const repoRoot = path.join(apiRoot, "..", "..");

loadDotenv({ path: path.join(repoRoot, ".env") });
loadDotenv({ path: path.join(apiRoot, ".env"), override: true });

process.env.VERCEL ??= "1";
process.env.TAPEHOST_RUNTIME ??= "serverless";

const port = Number(process.env.PORT ?? "3847");
const { default: handler } = await import("../api/index.js");

const server = createServer((req, res) => {
	void handler(req, res);
});

server.listen(port, () => {
	process.stdout.write(`tapehost-api bundle listening on http://127.0.0.1:${port}\n`);
});