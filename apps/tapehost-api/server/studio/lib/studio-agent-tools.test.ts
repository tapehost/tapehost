import { describe, expect, it } from "vitest";
import { STUDIO_AGENT_TOOL_NAMES } from "./studio-agent-tools.js";

describe("studio agent tools", () => {
	it("exposes sandbox, build, and preview tools", () => {
		expect(STUDIO_AGENT_TOOL_NAMES).toContain("run_build");
		expect(STUDIO_AGENT_TOOL_NAMES).toContain("check_preview_live");
		expect(STUDIO_AGENT_TOOL_NAMES).toContain("restart_sandbox");
		expect(STUDIO_AGENT_TOOL_NAMES).toContain("diagnose_sandbox");
	});
});