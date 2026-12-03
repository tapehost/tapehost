import { describe, expect, it } from "vitest";
import {
	deploymentStatusLabel,
	isOpaqueOrgSlug,
	networkProfileLabel,
	orgSlugForDisplay,
	shortAddress,
	shortDeploymentId,
	userFullName,
} from "./cli-labels";

describe("cli-labels", () => {
	it("maps network profiles", () => {
		expect(networkProfileLabel("operator-testnet-1952")).toBe(
			"X Layer testnet",
		);
	});

	it("maps deployment status", () => {
		expect(deploymentStatusLabel("done")).toBe("Complete");
	});

	it("hides opaque org slug by default", () => {
		const id = "XWegrUtA7C6lveIirstln";
		expect(orgSlugForDisplay(id, id)).toBe("—");
		expect(orgSlugForDisplay("dewdrip", id)).toBe("dewdrip");
	});

	it("detects opaque slug", () => {
		expect(isOpaqueOrgSlug("XWegrUtA7C6lveIirstln", "XWegrUtA7C6lveIirstln")).toBe(
			true,
		);
		expect(isOpaqueOrgSlug("dewdrip", "abc")).toBe(false);
	});

	it("joins first and last name", () => {
		expect(userFullName({ firstName: "Val", lastName: "Orga" })).toBe(
			"Val Orga",
		);
		expect(userFullName({ firstName: "  Val  ", lastName: "" })).toBe("Val");
		expect(userFullName({})).toBeNull();
	});

	it("shortens ids and addresses", () => {
		expect(shortDeploymentId("abcdef1234567890")).toBe("abcdef12…");
		expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe(
			"0x1234…5678",
		);
	});
});