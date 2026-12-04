import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEV_API_URL,
  DEV_WEB_URL,
  defaultApiUrl,
  defaultWebUrl,
  isWorkspaceCliEntry,
} from "./defaults";

const TESTNET_API = "https://api.testnet.tapehost.com";
const TESTNET_WEB = "https://testnet.tapehost.com";

describe("defaults", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses localhost when TAPEHOST_CLI_DEV=1", () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "1");
    expect(defaultApiUrl()).toBe(DEV_API_URL);
    expect(defaultWebUrl(DEV_API_URL)).toBe(DEV_WEB_URL);
  });

  it("uses testnet URLs when not in dev mode", () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "");
    delete process.env.TAPEHOST_CLI_DEV;
    expect(defaultApiUrl()).toBe(TESTNET_API);
    expect(defaultWebUrl(TESTNET_API)).toBe(TESTNET_WEB);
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