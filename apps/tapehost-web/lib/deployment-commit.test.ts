import { describe, expect, it } from "vitest";
import {
	deploymentCommitInfo,
	githubCommitUrl,
	isGenericDeploymentTitle,
	truncateCommitMessage,
} from "./deployment-commit";

describe("deploymentCommitInfo", () => {
	it("parses commit fields from deployment record", () => {
		expect(
			deploymentCommitInfo({
				sourceCommitSha: "968b0f5deadbeef",
				sourceCommitMessage: "Cap creators at five open projects on create.",
				title: "Cap creators at five open projects on create.",
				description: "Commit: 968b0f5deadbeef",
			}),
		).toEqual({
			sha: "968b0f5deadbeef",
			shortSha: "968b0f5",
			message: "Cap creators at five open projects on create.",
		});
	});

	it("falls back to description Commit prefix", () => {
		expect(
			deploymentCommitInfo({
				title: "Fix login",
				description: "Commit: abcdef0123456789",
			}),
		)?.toMatchObject({ shortSha: "abcdef0", message: "Fix login" });
	});

	it("truncates long commit messages at 72 chars", () => {
		const long = "a".repeat(100);
		expect(truncateCommitMessage(long).length).toBeLessThanOrEqual(73);
		expect(truncateCommitMessage(long).endsWith("…")).toBe(true);
	});

	it("builds GitHub commit URLs", () => {
		expect(
			githubCommitUrl("ValentineCodes", "active-web", "968b0f5deadbeef"),
		).toBe(
			"https://github.com/ValentineCodes/active-web/commit/968b0f5deadbeef",
		);
	});

	it("ignores generic deployment titles", () => {
		expect(isGenericDeploymentTitle("Manual deployment")).toBe(true);
		expect(
			deploymentCommitInfo({
				title: "Manual deployment",
				description: "Commit: abcdef0",
			}),
		)?.toMatchObject({ shortSha: "abcdef0", message: null });
	});

	it("maps legacy CLI deploy title for the project header", () => {
		expect(
			deploymentCommitInfo({
				title: "CLI deploy",
				description: "Deployed via tapehost CLI",
			}),
		)?.toMatchObject({ message: "tapehost deploy" });
	});
});