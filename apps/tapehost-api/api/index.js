/** Placeholder until `node esbuild.vercel.mjs` overwrites this file during build. */
export default function handler(_req, res) {
	res.statusCode = 503;
	res.setHeader("content-type", "text/plain");
	res.end("tapehost-api build pending");
}
