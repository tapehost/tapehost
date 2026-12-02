import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadCliSession, resolveApiUrl, resolveApiUrlFromEnvOrFile } from "../lib/config";
import { createTapehostClient, hasAuthCredentials } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";

export const whoamiCommand = defineCommand({
	meta: { description: "Show authenticated account" },
	async run() {
		p.intro("whoami");

		if (!hasAuthCredentials()) {
			p.log.message("Not signed in.");
			p.log.info(
				`Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`,
			);
			p.outro("");
			return;
		}

		const envOnly =
			Boolean(process.env.TAPEHOST_API_KEY?.trim()) && !loadCliSession();

		try {
			const session = loadCliSession();
			const apiUrl = resolveApiUrlFromEnvOrFile(session);
			const apiKey =
				process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
			if (!apiKey?.trim()) {
				throw new Error("Missing TAPEHOST_API_KEY");
			}
			const client = createTapehostClient({ apiUrl, apiKey });
			const profile = await withSpinner("Fetching account…", () =>
				client.user.get.query(),
			);
			if (!profile?.user) {
				p.log.message("Not signed in.");
				p.log.info("Run `tapehost login`.");
				p.outro("");
				return;
			}
			const lines = [
				`User: ${profile.user.email || profile.user.id}`,
				profile.user.primaryWalletAddress
					? `Wallet: ${profile.user.primaryWalletAddress}`
					: null,
				envOnly ? "Source: CI / environment (TAPEHOST_API_KEY)" : null,
				`API: ${apiUrl}`,
			].filter(Boolean);
			for (const line of lines) {
				p.log.info(line!);
			}
			p.outro("");
		} catch (error) {
			p.log.message("Not signed in.");
			p.log.info(
				error instanceof Error
					? error.message
					: "Credentials are invalid or expired. Run `tapehost login`.",
			);
			p.outro("");
		}
	},
});