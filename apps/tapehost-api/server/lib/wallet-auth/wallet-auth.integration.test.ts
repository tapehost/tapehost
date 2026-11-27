import type { IncomingMessage } from "node:http";
import { createServer as createHttpServer } from "node:http";
import express from "express";
import { toNodeHandler } from "better-auth/node";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { eq } from "drizzle-orm";
import { resetRateLimits } from "./rate-limit";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "../../../.env") });

const hasDb = Boolean(process.env.DATABASE_URL?.trim());
const describeIntegration = hasDb ? describe : describe.skip;

describeIntegration("wallet auth HTTP integration", () => {
	let baseUrl: string;
	let closeServer: (() => Promise<void>) | undefined;
	let db: typeof import("../../db").db;
	let member: typeof import("../../db/schema").member;
	let validateRequest: typeof import("../auth").validateRequest;

	const account = privateKeyToAccount(generatePrivateKey());
	const origin = "http://localhost:5173";

	beforeAll(async () => {
		if (hasDb) {
			const postgres = (await import("postgres")).default;
			const linkSql = readFileSync(
				path.join(root, "../../../drizzle/0209_wallet_link.sql"),
				"utf8",
			);
			const pg = postgres(process.env.DATABASE_URL!, { max: 1, ssl: "require" });
			try {
				await pg.unsafe(linkSql);
			} catch {
				// migration may already be applied
			} finally {
				await pg.end();
			}
		}

		process.env.TAPEHOST_WALLET_AUTH_ENABLED = "true";
		if (!process.env.BETTER_AUTH_SECRET?.trim()) {
			process.env.BETTER_AUTH_SECRET =
				"test-better-auth-secret-min-32-chars-ok";
		}
		process.env.BETTER_AUTH_URL = origin;

		const globalForAuth = globalThis as { betterAuthInstance?: unknown };
		delete globalForAuth.betterAuthInstance;

		const authModule = await import("../auth");
		const schemaModule = await import("../../db/schema");
		db = (await import("../../db")).db;
		member = schemaModule.member;
		validateRequest = authModule.validateRequest;

		const app = express();
		const handler = toNodeHandler(authModule.auth.handler);
		app.use("/api/auth", (req, res) => void handler(req, res));

		const server = createHttpServer(app);
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
		const address = server.address();
		if (!address || typeof address === "string") {
			throw new Error("Failed to bind test server");
		}
		baseUrl = `http://127.0.0.1:${address.port}`;
		closeServer = () =>
			new Promise((resolve, reject) =>
				server.close((err) => (err ? reject(err) : resolve())),
			);
		resetRateLimits();
	});

	afterAll(async () => {
		await closeServer?.();
		process.env.TAPEHOST_WALLET_AUTH_ENABLED = "false";
	});

	const postJson = async (
		path: string,
		body: unknown,
		headers: Record<string, string> = {},
	) => {
		const res = await fetch(`${baseUrl}${path}`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin,
				...headers,
			},
			body: JSON.stringify(body),
		});
		const json = await res.json().catch(() => ({}));
		return { res, json: json as Record<string, unknown> };
	};

	it("completes wallet login and validates session", async () => {
		const challenge = await postJson("/api/auth/wallet/challenge", {
			walletAddress: account.address,
			chainId: 1952,
		});
		expect(challenge.res.status).toBe(200);
		const challengeId = challenge.json.challengeId as string;
		const message = challenge.json.message as string;
		expect(challengeId).toBeTruthy();
		expect(message).toBeTruthy();

		const signature = await account.signMessage({ message });
		const verify = await postJson(
			"/api/auth/wallet/verify",
			{ challengeId, message, signature },
			{},
		);
		expect(verify.res.status).toBe(200);
		const setCookie = verify.res.headers.get("set-cookie");
		expect(setCookie).toMatch(/better-auth/);

		const userId = verify.json.userId as string;
		const membership = await db.query.member.findFirst({
			where: eq(member.userId, userId),
		});
		expect(membership?.role).toBe("owner");

		const req = { headers: { cookie: setCookie ?? "" } } as IncomingMessage;
		const resolved = await validateRequest(req);
		expect(resolved.session).not.toBeNull();
		expect(resolved.user?.id).toBe(userId);
	});

	it("rejects reused challenge", async () => {
		const challenge = await postJson("/api/auth/wallet/challenge", {
			walletAddress: account.address,
			chainId: 1952,
		});
		const challengeId = challenge.json.challengeId as string;
		const message = challenge.json.message as string;
		const signature = await account.signMessage({ message });

		const first = await postJson("/api/auth/wallet/verify", {
			challengeId,
			message,
			signature,
		});
		expect(first.res.status).toBe(200);

		const second = await postJson("/api/auth/wallet/verify", {
			challengeId,
			message,
			signature,
		});
		expect(second.res.status).toBeGreaterThanOrEqual(401);
	});

	it("rejects invalid signature", async () => {
		resetRateLimits();
		const challenge = await postJson("/api/auth/wallet/challenge", {
			walletAddress: account.address,
			chainId: 1952,
		});
		const verify = await postJson("/api/auth/wallet/verify", {
			challengeId: challenge.json.challengeId,
			message: challenge.json.message,
			signature:
				"0x1111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111",
		});
		expect(verify.res.status).toBeGreaterThanOrEqual(401);
	});
});