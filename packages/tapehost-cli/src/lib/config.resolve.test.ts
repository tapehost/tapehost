import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_API_URL, DEV_WEB_URL } from "./defaults";

const TESTNET_API = "https://api.testnet.tapehost.com";
const TESTNET_WEB = "https://testnet.tapehost.com";

describe("resolveApiUrlFromEnvOrFile", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("ignores saved testnet session when TAPEHOST_CLI_DEV=1", async () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "1");
    const { resolveApiUrlFromEnvOrFile, resolveWebUrlFromEnvOrFile } =
      await import("./config");
    const session = {
      apiUrl: TESTNET_API,
      webUrl: TESTNET_WEB,
      apiKey: "th_test",
    };
    expect(resolveApiUrlFromEnvOrFile(session)).toBe(DEV_API_URL);
    expect(resolveWebUrlFromEnvOrFile(session)).toBe(DEV_WEB_URL);
  });

  it("uses saved session when not in dev mode", async () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "");
    delete process.env.TAPEHOST_CLI_DEV;
    const { resolveApiUrlFromEnvOrFile, resolveWebUrlFromEnvOrFile } =
      await import("./config");
    const session = {
      apiUrl: TESTNET_API,
      webUrl: TESTNET_WEB,
      apiKey: "th_test",
    };
    expect(resolveApiUrlFromEnvOrFile(session)).toBe(TESTNET_API);
    expect(resolveWebUrlFromEnvOrFile(session)).toBe(TESTNET_WEB);
  });

  it("prefers TAPEHOST_API_URL over dev defaults", async () => {
    vi.stubEnv("TAPEHOST_CLI_DEV", "1");
    vi.stubEnv("TAPEHOST_API_URL", "https://custom.example");
    const { resolveApiUrlFromEnvOrFile } = await import("./config");
    expect(resolveApiUrlFromEnvOrFile(null)).toBe("https://custom.example");
  });
});