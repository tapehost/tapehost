import { describe, expect, it } from "vitest";
import { TAPEHOST_ORIGINS } from "./origins";
import {
	resolvePublicApiOrigin,
	resolvePublicWebOrigin,
	resolveTapeLinkBase,
} from "./resolve";

describe("resolvePublicWebOrigin", () => {
	it("prefers TAPEHOST_PUBLIC_URL", () => {
		expect(
			resolvePublicWebOrigin({
				TAPEHOST_PUBLIC_URL: "https://custom.example",
				BETTER_AUTH_URL: "https://auth.example",
			}),
		).toBe("https://custom.example");
	});

	it("falls back to BETTER_AUTH_URL then default", () => {
		expect(resolvePublicWebOrigin({ BETTER_AUTH_URL: "https://auth.example" })).toBe(
			"https://auth.example",
		);
		expect(resolvePublicWebOrigin({})).toBe(TAPEHOST_ORIGINS.web);
	});

	it("strips trailing slashes", () => {
		expect(
			resolvePublicWebOrigin({ TAPEHOST_PUBLIC_URL: "https://tapehost.com/" }),
		).toBe("https://tapehost.com");
	});
});

describe("resolvePublicApiOrigin", () => {
	it("uses env or default", () => {
		expect(resolvePublicApiOrigin({ TAPEHOST_API_URL: "https://api.custom.example" })).toBe(
			"https://api.custom.example",
		);
		expect(resolvePublicApiOrigin({})).toBe(TAPEHOST_ORIGINS.api);
	});
});

describe("resolveTapeLinkBase", () => {
	it("respects TAPEHOST_TAPE_LINK_BASE chain", () => {
		expect(
			resolveTapeLinkBase({
				TAPEHOST_TAPE_LINK_BASE: "http://localhost:5180",
			}),
		).toBe("http://localhost:5180");
		expect(
			resolveTapeLinkBase({ TAPEHOST_TAPE_LINK_BASE_URL: "https://browser.custom.example" }),
		).toBe("https://browser.custom.example");
		expect(resolveTapeLinkBase({})).toBe(TAPEHOST_ORIGINS.browser);
	});
});