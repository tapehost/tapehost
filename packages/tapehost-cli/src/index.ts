import { defineCommand, runCommand, runMain } from "citty";
import { handleNotSignedIn } from "./lib/cli-auth";
import { printCliUsage } from "./lib/cli-help";
import {
	handleProjectAccessError,
	handleRequestError,
	handleUnauthorizedError,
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

declare const __CLI_VERSION__: string;

function isVersionArg(arg: string): boolean {
	return arg === "--version" || arg === "-v" || arg === "-V";
}

const main = defineCommand({
	meta: {
		name: "tapehost",
		description: "Tapehost CLI — deploy static apps to TapeOut DeWEB",
		version: __CLI_VERSION__,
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
});

void (async () => {
	const rawArgs = process.argv.slice(2);
	if (rawArgs.length === 0) {
		await printCliUsage(main);
		return;
	}
	if (rawArgs.length === 1 && isVersionArg(rawArgs[0]!)) {
		console.log(__CLI_VERSION__);
		return;
	}
	if (
		rawArgs.includes("--help") ||
		rawArgs.includes("-h") ||
		rawArgs.includes("--version") ||
		rawArgs.includes("-v") ||
		rawArgs.includes("-V")
	) {
		await runMain(main, { rawArgs, showUsage: printCliUsage });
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
		if (handleUnauthorizedError(error)) {
			process.exit(1);
			return;
		}
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
})();