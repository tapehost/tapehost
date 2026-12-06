import path from "node:path";
import {
	clearProjectLink,
	loadProjectLink,
	saveProjectLink,
	type ProjectLink,
} from "./config";
import type { TapehostClient } from "./trpc";
import { CLI_DEPLOY_NETWORK_TESTNET } from "./deploy-network";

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
	options?: { cwd?: string; orgSlug?: string },
): Promise<ProjectLink> {
	const cwd = options?.cwd ?? process.cwd();
	const orgSlug = options?.orgSlug?.trim();
	let existing = loadProjectLink(cwd);
	if (existing) {
		if (orgSlug && existing.orgSlug !== orgSlug) {
			existing = { ...existing, orgSlug };
			saveProjectLink(existing, cwd);
		}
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
		defaultNetwork: CLI_DEPLOY_NETWORK_TESTNET,
		...(orgSlug ? { orgSlug } : {}),
	};
	saveProjectLink(link, cwd);
	return link;
}