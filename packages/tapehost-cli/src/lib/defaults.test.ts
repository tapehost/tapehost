import { TAPEHOST_ORIGINS } from "./production-origins";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEV_API_URL,
  DEV_WEB_URL,
  defaultApiUrl,
  defaultWebUrl,
  isWorkspaceCliEntry,
} from "./defaults";

describe("defaults", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses localhost when TAPEHOST_CLI_DEV=1", () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "1");
    expect(defaultApiUrl()).toBe(DEV_API_URL);
    expect(defaultWebUrl(DEV_API_URL)).toBe(DEV_WEB_URL);
  });

  it("uses production URLs when not in dev mode", () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "");
    delete process.env.TAPEHOST_CLI_DEV;
    expect(defaultApiUrl()).toBe(TAPEHOST_ORIGINS.api);
    expect(defaultWebUrl(TAPEHOST_ORIGINS.api)).toBe(TAPEHOST_ORIGINS.web);
  });

  it("detects monorepo workspace CLI from entry path", () => {
    expect(
      isWorkspaceCliEntry(
        "/repo/packages/tapehost-cli/dist/index.js",
      ),
    ).toBe(true);
    expect(
      isWorkspaceCliEntry("/usr/lib/node_modules/@tapehost/cli/dist/index.js"),
    ).toBe(false);
  });

  it("maps local apiUrl to local webUrl even in prod mode", () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "");
    delete process.env.TAPEHOST_CLI_DEV;
    expect(defaultWebUrl("http://127.0.0.1:4000")).toBe(DEV_WEB_URL);
    expect(defaultWebUrl("http://localhost:4000")).toBe(DEV_WEB_URL);
  });
});