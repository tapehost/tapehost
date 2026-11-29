import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyGithubWebhookInstallation } from "../../src/next-api/pages/deploy/github-webhook-verify";

function sign(payload: string, secret: string): string {
	return `sha256=${crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;
}

describe("verifyGithubWebhookInstallation", () => {
	it("verifies against raw JSON payload preserving whitespace and returns all matching githubIds", async () => {
		const rawPayload = '{ "ref": "refs/heads/main",\n  "installation": { "id": 186864626 } }';
		const secret = "test-webhook-secret";
		const res = await verifyGithubWebhookInstallation({
			payload: rawPayload,
			signature: sign(rawPayload, secret),
			installations: [
				{ githubId: "gh-1", githubWebhookSecret: secret },
				{ githubId: "gh-2", githubWebhookSecret: secret },
				{ githubId: "gh-other", githubWebhookSecret: "different-secret" },
			],
		});

		expect(res).toEqual({
			status: "ok",
			verifiedGithubIds: ["gh-1", "gh-2"],
			primaryGithubId: "gh-1",
		});
	});

	it("returns unauthorized on invalid signature", async () => {
		const rawPayload = '{"ref":"refs/heads/main"}';
		const res = await verifyGithubWebhookInstallation({
			payload: rawPayload,
			signature: sign(rawPayload, "wrong-secret"),
			installations: [{ githubId: "gh-1", githubWebhookSecret: "real-secret" }],
		});
		expect(res).toEqual({ status: "unauthorized" });
	});

	it("returns missing_secret when no installation has a webhook secret", async () => {
		const res = await verifyGithubWebhookInstallation({
			payload: "{}",
			signature: "sha256=deadbeef",
			installations: [{ githubId: "gh-1", githubWebhookSecret: null }],
		});
		expect(res).toEqual({ status: "missing_secret" });
	});
});
