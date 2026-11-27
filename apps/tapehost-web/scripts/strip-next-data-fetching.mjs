import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pagesDir = path.join(root, "pages-next");
const marker = "export async function getServerSideProps";

const stripImports = [
	/import type \{ GetServerSidePropsContext \} from "next";\n?/g,
	/import type \{ InferGetServerSidePropsType \} from "next";\n?/g,
	/import \{ createServerSideHelpers \} from "@trpc\/react-query\/server";\n?/g,
	/import \{ validateRequest \} from "@tapehost\/server\/lib\/auth";\n?/g,
	/import \{ appRouter \} from "@\/server\/api\/root";\n?/g,
	/import superjson from "superjson";\n?/g,
];

const stripGetServerSideProps = (text) => {
	const start = text.indexOf(marker);
	if (start === -1) return text;

	let i = start + marker.length;
	let parenDepth = 0;
	for (; i < text.length; i++) {
		const ch = text[i];
		if (ch === "(") parenDepth++;
		else if (ch === ")") parenDepth--;
		else if (ch === "{" && parenDepth === 0) {
			let braceDepth = 0;
			for (let j = i; j < text.length; j++) {
				const c = text[j];
				if (c === "{") braceDepth++;
				else if (c === "}") {
					braceDepth--;
					if (braceDepth === 0) {
						return `${text.slice(0, start).trimEnd()}\n`;
					}
				}
			}
			return text.slice(0, start).trimEnd();
		}
	}
	return text.slice(0, start).trimEnd();
};

const fixPageProps = (text) =>
	text.replace(
		/\s*props:\s*InferGetServerSidePropsType<typeof getServerSideProps>,\n?/g,
		"",
	);

const walk = (dir) => {
	for (const name of fs.readdirSync(dir)) {
		const full = path.join(dir, name);
		if (fs.statSync(full).isDirectory()) {
			walk(full);
			continue;
		}
		if (!/\.tsx?$/.test(name)) continue;

		let text = fs.readFileSync(full, "utf8");
		text = stripGetServerSideProps(text);
		text = fixPageProps(text);
		for (const re of stripImports) {
			text = text.replace(re, "");
		}
		text = text.replace(/\n{3,}/g, "\n\n");
		fs.writeFileSync(full, text);
	}
};

walk(pagesDir);
console.log("Stripped getServerSideProps from pages-next");