import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveOrgSlugFromArgs } from "./org-context";

describe("resolveOrgSlugFromArgs", () => {
	const dirs: string[] = [];

	afterEach(() => {
		for (const dir of dirs) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
		dirs.length = 0;
		delete process.env.TAPEHOST_ORG;
	});

	it("prefers --org over link file org", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tapehost-org-"));
		dirs.push(dir);
		fs.mkdirSync(path.join(dir, ".tapehost"), { recursive: true });
		fs.writeFileSync(
			path.join(dir, ".tapehost", "project.json"),
			JSON.stringify({ projectId: "p1", orgSlug: "from-link" }),
		);
		expect(
			resolveOrgSlugFromArgs({ org: "from-arg" }, dir),
		).toBe("from-arg");
	});

	it("ignores project link when useProjectLink is false", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tapehost-org-"));
		dirs.push(dir);
		fs.mkdirSync(path.join(dir, ".tapehost"), { recursive: true });
		fs.writeFileSync(
			path.join(dir, ".tapehost", "project.json"),
			JSON.stringify({ projectId: "p1", orgSlug: "from-link" }),
		);
		expect(
			resolveOrgSlugFromArgs({}, dir, { useProjectLink: false }),
		).toBeUndefined();
	});

	it("uses org from project link when args and env are empty", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tapehost-org-"));
		dirs.push(dir);
		fs.mkdirSync(path.join(dir, ".tapehost"), { recursive: true });
		fs.writeFileSync(
			path.join(dir, ".tapehost", "project.json"),
			JSON.stringify({ projectId: "p1", orgSlug: "gandolph" }),
		);
		expect(resolveOrgSlugFromArgs({}, dir)).toBe("gandolph");
	});
});