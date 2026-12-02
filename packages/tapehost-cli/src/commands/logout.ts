import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { clearAllCredentials } from "../lib/config";

export const logoutCommand = defineCommand({
	meta: { name: "logout", description: "Clear local credentials" },
	run() {
		clearAllCredentials();
		p.outro("Logged out");
	},
});