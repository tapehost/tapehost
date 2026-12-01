import { defineCommand, runCommand } from "citty";
import { orgsListCommand } from "./orgs/list";

export const orgsCommand = defineCommand({
	meta: { description: "Organization membership" },
	subCommands: {
		list: orgsListCommand,
	},
	run(context) {
		return runCommand(orgsListCommand, { rawArgs: context.rawArgs });
	},
});