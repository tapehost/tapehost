import { createHash, randomBytes } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { db } from "../db";
import { cliDeviceAuth } from "../db/schema/cli-device-auth";
import { resolveTapehostApiUrl } from "../utils/tapehost-build/operator-publish-env";
import { createApiKey } from "./user";

const DEVICE_TTL_MS = 10 * 60 * 1000;

export function hashDeviceCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

function generateUserCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export async function createCliDeviceSession(webBaseUrl: string) {
  const code = generateUserCode();
  const expiresAt = new Date(Date.now() + DEVICE_TTL_MS).toISOString();
  const [row] = await db
    .insert(cliDeviceAuth)
    .values({
      codeHash: hashDeviceCode(code),
      status: "pending",
      expiresAt,
    })
    .returning({ id: cliDeviceAuth.id });

  if (!row) {
    throw new Error("Failed to create CLI device session");
  }

  const pollPath = `/cli/login?code=${encodeURIComponent(code)}`;
  const pollUrl = `${webBaseUrl.replace(/\/$/, "")}${pollPath}`;
  return { code, pollUrl, expiresAt };
}

export async function expireStaleDevices() {
  const now = new Date().toISOString();
  await db
    .update(cliDeviceAuth)
    .set({ status: "expired" })
    .where(
      and(
        eq(cliDeviceAuth.status, "pending"),
        lt(cliDeviceAuth.expiresAt, now),
      ),
    );
}

export async function pollCliDevice(code: string) {
  await expireStaleDevices();
  const codeHash = hashDeviceCode(code);
  const row = await db.query.cliDeviceAuth.findFirst({
    where: eq(cliDeviceAuth.codeHash, codeHash),
  });

  if (!row) {
    return { status: "expired" as const };
  }
  if (row.status === "expired" || row.expiresAt < new Date().toISOString()) {
    return { status: "expired" as const };
  }
  if (row.status !== "completed" || !row.apiKey) {
    return { status: "pending" as const };
  }

  const apiUrl = resolveTapehostApiUrl();
  const webUrl =
    process.env.TAPEHOST_PUBLIC_WEB_URL?.trim() ||
    process.env.TAPEHOST_PUBLIC_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:5173";

  if (!row.consumedAt) {
    await db
      .update(cliDeviceAuth)
      .set({
        consumedAt: new Date().toISOString(),
        apiKey: null,
      })
      .where(eq(cliDeviceAuth.id, row.id));
  }

  return {
    status: "completed" as const,
    apiKey: row.apiKey,
    apiUrl: apiUrl.replace(/\/$/, ""),
    webUrl: webUrl.replace(/\/$/, ""),
  };
}

export async function confirmCliDevice(
  code: string,
  userId: string,
  organizationId: string,
) {
  await expireStaleDevices();
  const codeHash = hashDeviceCode(code);
  const row = await db.query.cliDeviceAuth.findFirst({
    where: eq(cliDeviceAuth.codeHash, codeHash),
  });

  if (!row) {
    throw new Error("Invalid or expired CLI login code");
  }
  if (row.status === "completed") {
    if (row.userId === userId) {
      return true;
    }
    throw new Error("CLI login code already used");
  }
  if (row.status !== "pending") {
    throw new Error("Invalid or expired CLI login code");
  }
  if (row.expiresAt < new Date().toISOString()) {
    await db
      .update(cliDeviceAuth)
      .set({ status: "expired" })
      .where(eq(cliDeviceAuth.id, row.id));
    throw new Error("CLI login code expired");
  }

  const created = await createApiKey(userId, {
    name: `CLI ${new Date().toISOString().slice(0, 10)}`,
    prefix: "thcli",
    metadata: {
      organizationId: organizationId || "",
      cliDevice: true,
    },
    rateLimitEnabled: false,
  });

  await db
    .update(cliDeviceAuth)
    .set({
      status: "completed",
      userId,
      organizationId,
      apiKey: created.key,
    })
    .where(eq(cliDeviceAuth.id, row.id));

  return true;
}
