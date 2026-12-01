import path from "node:path";
import {
	clearProjectLink,
	loadProjectLink,
	saveProjectLink,
	type ProjectLink,
} from "./config";
import type { TapehostClient } from "./trpc";

function isStaleProjectLinkError(error: unknown): boolean {
	if (!(error instanceof Error)) {
		return false;
	}
	const msg = error.message.toLowerCase();
	return (
		msg.includes("do not have access to this project") ||
		msg.includes("project not found") ||
		msg.includes("not authorized")
	);
}

export async function ensureProjectLink(
	client: TapehostClient,
	cwd = process.cwd(),
): Promise<ProjectLink> {
	let existing = loadProjectLink(cwd);
	if (existing) {
		try {
			await client.project.one.query({ projectId: existing.projectId });
			return existing;
		} catch (error) {
			if (!isStaleProjectLinkError(error)) {
				throw error;
			}
			clearProjectLink(cwd);
		}
	}
	const folderName = path.basename(cwd);
	const name = folderName || "app";
	const created = await client.project.ensureCliProject.mutate({
		name,
		buildPath: "/",
	});
	const link: ProjectLink = {
		projectId: created.projectId,
		defaultNetwork: "operator-testnet-1952",
	};
	saveProjectLink(link, cwd);
	return link;
}