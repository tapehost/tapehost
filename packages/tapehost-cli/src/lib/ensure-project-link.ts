import path from "node:path";
import {
	clearProjectLink,
	loadProjectLink,
	saveProjectLink,
	type ProjectLink,
} from "./config";
import { slugify } from "./slug";
import type { TapehostClient } from "./trpc";

function isStaleProjectLinkError(error: unknown): boolean {
	if (!(error instanceof Error)) {
		return false;
	}
	const msg = error.message.toLowerCase();
	return (
		msg.includes("not authorized to access this service") ||
		msg.includes("not authorized to access this application") ||
		msg.includes("don't have access to this service") ||
		msg.includes("service not found")
	);
}

export async function ensureProjectLink(
	client: TapehostClient,
	cwd = process.cwd(),
): Promise<ProjectLink> {
	const existing = loadProjectLink(cwd);
	if (existing) {
		try {
			await client.application.one.query({
				applicationId: existing.applicationId,
			});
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
	const created = await client.application.ensureCliProject.mutate({
		name,
		buildPath: "/",
	});
	const link: ProjectLink = {
		applicationId: created.applicationId,
		projectId: created.projectId,
		environmentId: created.environmentId,
		defaultNetwork: "operator-testnet-1952",
	};
	saveProjectLink(link, cwd);
	return link;
}