import fs from "node:fs";
import { resolveApiUrl } from "./config";
import { resolveApiKey } from "./trpc";

export async function uploadCliSource(
	deploymentId: string,
	zipPath: string,
): Promise<void> {
	const apiUrl = resolveApiUrl();
	const apiKey = resolveApiKey();
	const body = fs.readFileSync(zipPath);
	const res = await fetch(`${apiUrl}/api/cli/deploy/${deploymentId}/source`, {
		method: "PUT",
		headers: {
			"x-api-key": apiKey,
			"content-type": "application/zip",
		},
		body,
	});
	if (!res.ok) {
		const text = await res.text();
		let message = text;
		try {
			const json = JSON.parse(text) as { message?: string };
			message = json.message ?? text;
		} catch {
			// use raw text
		}
		throw new Error(message || `Upload failed (${res.status})`);
	}
}