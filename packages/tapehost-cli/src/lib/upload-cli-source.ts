import fs from "node:fs";
import { resolveApiUrl } from "./config";
import { resolveApiKey, TAPEHOST_ORG_SLUG_HEADER } from "./trpc";

export async function uploadCliSource(
  deploymentId: string,
  zipPath: string,
  auth?: { apiUrl: string; apiKey: string; orgSlug?: string },
): Promise<void> {
  const apiUrl = (auth?.apiUrl || resolveApiUrl()).replace(/\/$/, "");
  const apiKey = auth?.apiKey || resolveApiKey();
  const orgSlug = auth?.orgSlug?.trim();
  const body = fs.readFileSync(zipPath);
  const headers: Record<string, string> = {
    "x-api-key": apiKey,
    "content-type": "application/zip",
  };
  if (orgSlug) {
    headers[TAPEHOST_ORG_SLUG_HEADER] = orgSlug;
  }
  const res = await fetch(`${apiUrl}/api/cli/deploy/${deploymentId}/source`, {
    method: "PUT",
    headers,
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const json = JSON.parse(text) as { message?: string };
      message = json.message ?? text;
    } catch {
      // use raw text
    }
    throw new Error(message || `Upload failed (${res.status})`);
  }
}
