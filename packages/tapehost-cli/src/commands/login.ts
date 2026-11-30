import * as p from "@clack/prompts";
import open from "open";
import { defineCommand } from "citty";
import { browserLocalUrl, resolveApiUrl, resolveWebUrl } from "../lib/config";
import {
	createDeviceSession,
	persistDeviceLogin,
	pollUntilDeviceComplete,
} from "../lib/device-auth";
import { createTapehostClient } from "../lib/trpc";

export const loginCommand = defineCommand({
	meta: { description: "Sign in via browser" },
	async run() {
		const apiUrl = resolveApiUrl();
		const webUrl = resolveWebUrl();
		p.intro("Tapehost login");
		const device = await createDeviceSession(apiUrl);
		const authUrl = browserLocalUrl(
			device.pollUrl.startsWith("http")
				? device.pollUrl
				: `${webUrl}${device.pollUrl.startsWith("/") ? device.pollUrl : `/${device.pollUrl}`}`,
		);
		p.log.info(
			`Opening browser to sign in and link the CLI.\nIf it does not open, visit:\n${authUrl}`,
		);
		await open(authUrl).catch(() => undefined);
		const spinner = p.spinner();
		spinner.start("Waiting for authorization…");
		const result = await pollUntilDeviceComplete(device.code, apiUrl);
		if (result.status === "expired") {
			spinner.stop("Login expired");
			p.cancel("Code expired — run `tapehost login` again.");
			process.exit(1);
		}
		if (result.status !== "completed") {
			spinner.stop("Login failed");
			p.cancel("Authorization failed.");
			process.exit(1);
		}
		persistDeviceLogin(result);
		spinner.stop("Logged in");
		const client = createTapehostClient();
		const profile = await client.user.get.query();
		const email = profile?.user?.email ?? profile?.user?.primaryWalletAddress;
		p.outro(email ? `Signed in as ${email}` : "Signed in");
	},
});