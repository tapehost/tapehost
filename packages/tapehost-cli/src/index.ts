import { defineCommand, runCommand, runMain } from "citty";
import { handleNotSignedIn } from "./lib/cli-auth";
import {
	handleProjectAccessError,
	handleRequestError,
} from "./lib/cli-request-error";
import { deployCommand } from "./commands/deploy";
import { deploymentsCommand } from "./commands/deployments";
import { initCommand } from "./commands/init";
import { inspectCommand } from "./commands/inspect";
import { linkCommand } from "./commands/link";
import { loginCommand } from "./commands/login";
import { logoutCommand } from "./commands/logout";
import { operatorCommand } from "./commands/operator";
import { orgsCommand } from "./commands/orgs";
import { whoamiCommand } from "./commands/whoami";

const subCommandNames = [
	"init",
	"login",
	"logout",
	"whoami",
	"orgs",
	"operator",
	"link",
	"deploy",
	"deployments",
	"inspect",
] as const;

const main = defineCommand({
	meta: {
		name: "tapehost",
		description:
			"Tapehost CLI — deploy static apps to TapeOut DeWEB (tapehost)",
	},
	subCommands: {
		init: initCommand,
		login: loginCommand,
		logout: logoutCommand,
		whoami: whoamiCommand,
		orgs: orgsCommand,
		operator: operatorCommand,
		link: linkCommand,
		deploy: deployCommand,
		deployments: deploymentsCommand,
		inspect: inspectCommand,
	},
	run(context) {
		// citty runs parent `run` after every subcommand; only default to deploy
		// when the user did not invoke an explicit subcommand (e.g. bare `tapehost`).
		const first = context.rawArgs.find((arg) => !arg.startsWith("-"));
		if (first && subCommandNames.includes(first as (typeof subCommandNames)[number])) {
			return;
		}
		return runCommand(deployCommand, { rawArgs: context.rawArgs });
	},
});

void (async () => {
	const rawArgs = process.argv.slice(2);
	if (
		rawArgs.includes("--help") ||
		rawArgs.includes("-h") ||
		(rawArgs.length === 1 && rawArgs[0] === "--version")
	) {
		await runMain(main);
		return;
	}
	try {
		await runCommand(main, { rawArgs });
	} catch (error) {
		if (handleNotSignedIn(error)) {
			process.exit(1);
			return;
		}
		if (handleRequestError(error)) {
			process.exit(1);
			return;
		}
		if (handleProjectAccessError(error)) {
			process.exit(1);
			return;
		}
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
})();