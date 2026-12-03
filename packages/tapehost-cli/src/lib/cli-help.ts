import type { CommandDef } from "citty";
import { renderUsage } from "citty";
import { colors } from "consola/utils";

/** Citty wraps names in backticks; colorize them like consola-backed help did. */
function colorizeHelpBackticks(text: string): string {
	return text.replace(/`([^`]+)`/g, (_match, inner: string) => colors.cyan(inner));
}

export async function printCliUsage(cmd: CommandDef, parent?: CommandDef) {
	const text = colorizeHelpBackticks(await renderUsage(cmd, parent));
	process.stdout.write(`${text}\n\n`);
}