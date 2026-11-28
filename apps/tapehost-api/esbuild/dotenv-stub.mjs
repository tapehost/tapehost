/** Vercel injects env at runtime; dotenv's CJS `require("fs")` breaks ESM bundles. */
export function config() {
	return { parsed: {} };
}

export function parse() {
	return {};
}

export default { config, parse };