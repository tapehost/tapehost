import { defineCommand, runCommand } from "citty";
import { orgsListCommand } from "./orgs/list";

export const orgsCommand = defineCommand({
	meta: { name: "orgs", description: "Organization membership" },
	subCommands: {
		list: orgsListCommand,
	},
	run(context) {
		// citty runs parent `run` after every subcommand; only default to list when
		// the user invoked `tapehost orgs` without an explicit `list`.
		const first = context.rawArgs.find((arg) => !arg.startsWith("-"));
		if (first === "list") {
			return;
		}
		return runCommand(orgsListCommand, { rawArgs: context.rawArgs });
	},
});