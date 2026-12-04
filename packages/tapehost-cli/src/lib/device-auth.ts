import {
  browserLocalUrl,
  resolveApiUrl,
  resolveApiUrlFromEnvOrFile,
  resolveWebUrl,
  resolveWebUrlFromEnvOrFile,
  saveCliSession,
} from "./config";

export type DeviceCreateResponse = {
  code: string;
  pollUrl: string;
  expiresAt: string;
};

export type DevicePollResponse =
  | { status: "pending" }
  | { status: "expired" }
  | { status: "completed"; apiKey: string; apiUrl: string; webUrl: string };

export async function createDeviceSession(
  apiUrl = resolveApiUrl(),
): Promise<DeviceCreateResponse> {
  const res = await fetch(`${apiUrl}/api/cli/device`, { method: "POST" });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `Device login failed (${res.status})`);
  }
  return res.json() as Promise<DeviceCreateResponse>;
}

export async function pollDeviceSession(
  code: string,
  apiUrl = resolveApiUrl(),
): Promise<DevicePollResponse> {
  const res = await fetch(
    `${apiUrl}/api/cli/device/${encodeURIComponent(code)}`,
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `Device poll failed (${res.status})`);
  }
  return res.json() as Promise<DevicePollResponse>;
}

export async function pollUntilDeviceComplete(
  code: string,
  apiUrl = resolveApiUrl(),
): Promise<DevicePollResponse> {
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    const result = await pollDeviceSession(code, apiUrl);
    if (result.status !== "pending") {
      return result;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Login timed out waiting for browser authorization");
}
export function persistDeviceLogin(
  result: Extract<DevicePollResponse, { status: "completed" }>,
) {
  const sessionBase = {
    apiUrl: result.apiUrl,
    webUrl: browserLocalUrl(result.webUrl || resolveWebUrl()),
    apiKey: result.apiKey,
  };
  saveCliSession({
    apiUrl: resolveApiUrlFromEnvOrFile(sessionBase),
    webUrl: resolveWebUrlFromEnvOrFile(sessionBase),
    apiKey: result.apiKey,
  });
}
