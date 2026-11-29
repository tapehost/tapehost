import type express from "express";

const upstream = () =>
	process.env.TAPEHOST_MAINNET_FORK_RPC?.trim() ??
	process.env.XLAYER_MAINNET_RPC?.trim() ??
	process.env.LOCAL_RPC?.trim() ??
	"https://rpc.xlayer.tech";

/** Browser-safe JSON-RPC proxy for chain 196 (Tape viewer CSP connect-src 'self'). */
export const mainnetRpcProxy = async (
	req: express.Request,
	res: express.Response,
) => {
	if (req.method !== "POST") {
		res.status(405).send("POST only");
		return;
	}
	const body = req.body;
	const resUp = await fetch(upstream(), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	const text = await resUp.text();
	res.status(resUp.status);
	res.setHeader("Content-Type", "application/json");
	res.send(text);
};