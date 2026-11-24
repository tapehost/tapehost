import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"components",
	"layouts",
	"onboarding-layout.tsx",
);

let text = fs.readFileSync(file, "utf8");
const marker =
	"mx-auto flex w-full max-w-lg flex-1 flex-col justify-center space-y-6 px-4 py-8 sm:px-6 lg:px-10";

if (text.includes(marker)) {
	console.log("onboarding-layout padding already patched");
	process.exit(0);
}

text = text.replace(
	"className=\"flex w-full flex-1 flex-col justify-center space-y-6 max-w-lg mx-auto py-8\"",
	'className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center space-y-6 px-4 py-8 sm:px-6 lg:px-10"',
);
text = text.replace(
	'className="mx-auto flex w-full max-w-lg items-center justify-center gap-1 pb-6 text-muted-foreground sm:justify-end"',
	'className="mx-auto flex w-full max-w-lg items-center justify-center gap-1 px-4 pb-6 text-muted-foreground sm:justify-end sm:px-6 lg:px-10"',
);

fs.writeFileSync(file, text);
console.log("Patched onboarding-layout horizontal padding for Vite");