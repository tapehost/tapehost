import type express from "express";
import { harmonizeXLayerTestnetRpc } from "./tapehost-build/operator-publish-env.js";

const upstream = () => {
	harmonizeXLayerTestnetRpc(process.env);
	return process.env.X_LAYER_TESTNET_RPC!.trim();
};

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