import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { clearGlobalCredentials } from "../lib/config";

export const logoutCommand = defineCommand({
	meta: { description: "Clear local credentials" },
	run() {
		clearGlobalCredentials();
		p.outro("Logged out");
	},
});