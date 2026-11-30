import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { resolveApiUrl } from "../lib/config";
import { createTapehostClient, hasAuthCredentials } from "../lib/trpc";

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

		try {
			const client = createTapehostClient();
			const profile = await client.user.get.query();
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
			].filter(Boolean);
			for (const line of lines) {
				p.log.info(line!);
			}
			p.outro("");
		} catch {
			p.log.message("Not signed in.");
			p.log.info("Credentials are invalid or expired. Run `tapehost login`.");
			p.outro("");
		}
	},
});