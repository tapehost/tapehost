import type { Express, Request, Response } from "express";
import {
	createCliDeviceSession,
	pollCliDevice,
} from "../services/cli-device-auth";

function resolveWebBaseUrl(): string {
	const explicit = process.env.TAPEHOST_PUBLIC_WEB_URL?.trim();
	if (explicit) {
		return explicit.replace(/\/$/, "");
	}
	return "http://localhost:5173";
}

export function registerCliDeviceRoutes(app: Express) {
	app.post("/api/cli/device", async (req, res) => {
		try {
			const webBase = resolveWebBaseUrl();
			const session = await createCliDeviceSession(webBase);
			res.json(session);
		} catch (error) {
			console.error("cli device create", error);
			res.status(500).json({ message: "Failed to start CLI login" });
		}
	});

	app.get("/api/cli/device/:code", async (req, res) => {
		const code = String(req.params.code ?? "");
		if (!code.trim()) {
			res.status(400).json({ message: "Missing code" });
			return;
		}
		try {
			const result = await pollCliDevice(code);
			res.json(result);
		} catch (error) {
			console.error("cli device poll", error);
			res.status(500).json({ message: "Failed to poll CLI login" });
		}
	});
}