import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"styles",
	"globals.css",
);

const marker = "/* Vite shell — same layout as Next.js _document.tsx */";
let text = fs.readFileSync(file, "utf8");

if (text.includes(marker)) {
	console.log("globals.css Vite shell patch already applied");
	process.exit(0);
}

text = text.replace(
	/@layer base \{\n\t\* \{\n\t\t@apply border-border;\n\t\}\n\n\tbody \{\n\t\t@apply bg-background text-foreground;\n\t\}/,
	`@layer base {
	${marker}
	html {
		@apply h-full font-sans;
	}

	* {
		@apply border-border;
	}

	body {
		@apply m-0 flex min-h-svh w-full flex-col font-sans antialiased bg-background text-foreground;
	}

	#root {
		@apply flex min-h-svh w-full flex-1 flex-col;
	}`,
);

fs.writeFileSync(file, text);
console.log("Patched globals.css with Vite document shell");