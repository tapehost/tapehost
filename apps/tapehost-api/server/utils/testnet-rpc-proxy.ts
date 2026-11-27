import type express from "express";

const upstream = () =>
	process.env.XLAYER_TESTNET_RPC?.trim() ??
	"https://testrpc.xlayer.tech/berachain_testnet";

/** Browser-safe JSON-RPC proxy for chain 1952 (Tape viewer CSP connect-src 'self'). */
export const testnetRpcProxy = async (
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