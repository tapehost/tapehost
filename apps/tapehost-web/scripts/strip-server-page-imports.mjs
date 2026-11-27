import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pagesDir = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"pages-next",
);

const cleanImportLine = (line, symbols) => {
	const match = line.match(
		/^import\s+(type\s+)?\{([^}]+)\}\s+from\s+["']@tapehost\/server[^"']*["'];\s*$/,
	);
	if (!match) return line;

	const isType = Boolean(match[1]);
	const parts = match[2]
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	const kept = parts.filter((p) => !symbols.includes(p.split(" as ")[0].trim()));
	if (kept.length === 0) return "";
	if (kept.length === parts.length) return line;
	return `import ${isType ? "type " : ""}{ ${kept.join(", ")} } from "@tapehost/server";\n`;
};

const walk = (dir) => {
	for (const name of fs.readdirSync(dir)) {
		const full = path.join(dir, name);
		if (fs.statSync(full).isDirectory()) {
			walk(full);
			continue;
		}
		if (!name.endsWith(".tsx") && !name.endsWith(".ts")) continue;

		let text = fs.readFileSync(full, "utf8");
		const usesValidate = /\bvalidateRequest\s*\(/.test(text);
		const usesAdmin = /\bisAdminPresent\s*\(/.test(text);
		const usesGetUser = /\bgetUserByToken\s*\(/.test(text);

		const lines = text.split("\n");
		const next = lines
			.map((line) => {
				let out = line;
				if (!usesValidate) {
					out = cleanImportLine(out, ["validateRequest"]);
				}
				if (!usesAdmin) {
					out = cleanImportLine(out, ["isAdminPresent"]);
				}
				if (!usesGetUser && !line.includes("typeof getUserByToken")) {
					out = cleanImportLine(out, ["getUserByToken"]);
				}
				if (out === 'import  from "@tapehost/server";\n' || out === 'import  from "@tapehost/server";')
					return "";
				return out;
			})
			.filter((line, i, arr) => line !== "" || arr[i - 1] !== "");

		fs.writeFileSync(full, `${next.join("\n")}\n`);
	}
};

walk(pagesDir);
console.log("Stripped unused @tapehost/server page imports");