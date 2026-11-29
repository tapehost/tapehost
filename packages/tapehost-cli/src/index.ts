import { defineCommand, runMain } from "citty";
import { deployCommand } from "./commands/deploy";
import { deploymentsCommand } from "./commands/deployments";
import { initCommand } from "./commands/init";
import { inspectCommand } from "./commands/inspect";
import { linkCommand } from "./commands/link";
import { loginCommand } from "./commands/login";
import { logoutCommand } from "./commands/logout";
import { whoamiCommand } from "./commands/whoami";

const main = defineCommand({
	meta: {
		name: "tapehost",
		description: "Tapehost CLI — deploy static apps to TapeOut DeWEB",
	},
	subCommands: {
		init: initCommand,
		login: loginCommand,
		logout: logoutCommand,
		whoami: whoamiCommand,
		link: linkCommand,
		deploy: deployCommand,
		deployments: deploymentsCommand,
		inspect: inspectCommand,
	},
});

runMain(main);