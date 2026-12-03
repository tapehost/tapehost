import * as p from "@clack/prompts";
import { loadProjectLink, type ProjectLink } from "./config";

export function requireProjectLink(): ProjectLink {
	const link = loadProjectLink();
	if (link) {
		return link;
	}
	p.cancel("This directory is not linked to Tapehost.");
	p.log.info("Run `tapehost link` to pick a project, or `tapehost init` to create one.");
	process.exit(1);
}