import type express from "express";
import { harmonizeXLayerMainnetRpc } from "./tapehost-build/operator-publish-env.js";

const upstream = () => {
	harmonizeXLayerMainnetRpc(process.env);
	const explicit =
		process.env.X_LAYER_MAINNET_RPC?.trim() ??
		process.env.TAPEHOST_MAINNET_FORK_RPC?.trim();
	if (explicit) {
		return explicit;
	}
	return process.env.X_LAYER_MAINNET_RPC!.trim();
};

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