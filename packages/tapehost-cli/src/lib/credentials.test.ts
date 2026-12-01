import { describe, expect, it } from "vitest";

describe("credentials v2 session", () => {
  it("expects a single session object per login", () => {
    const file = {
      version: 2,
      session: {
        apiUrl: "https://api.example.com",
        webUrl: "https://app.example.com",
        apiKey: "thcli_test",
      },
    };
    expect(file.session.apiKey).toBe("thcli_test");
    expect(file.version).toBe(2);
  });
});