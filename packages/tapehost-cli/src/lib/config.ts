import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  defaultApiUrl,
  defaultWebUrl,
  isLocalApiUrl,
  isMonorepoDevCli,
} from "./defaults";

export type CliSession = {
  apiUrl: string;
  webUrl: string;
  apiKey: string;
};

/** @deprecated Use CliSession */
export type OrgProfile = CliSession;

export type CredentialsFile = {
  version: 2;
  session: CliSession;
};

type LegacyCredentialsFileV2 = {
  version: 2;
  defaultOrgSlug: string;
  profiles: Record<string, CliSession>;
};

const PROJECT_LINK_DEFAULT_NETWORK = "operator-testnet-1952" as const;

export type ProjectLink = {
  projectId: string;
  defaultNetwork?: typeof PROJECT_LINK_DEFAULT_NETWORK;
  /** Org slug when linked; used when --org / TAPEHOST_ORG are unset. */
  orgSlug?: string;
};

const globalConfigDir = () => path.join(os.homedir(), ".config", "tapehost");

export const globalCredentialsPath = () =>
  path.join(globalConfigDir(), "credentials.json");

export const projectLinkPath = (cwd = process.cwd()) =>
  path.join(cwd, ".tapehost", "project.json");

function normalizeSession(raw: CliSession): CliSession {
  return {
    apiUrl: raw.apiUrl.replace(/\/$/, ""),
    webUrl: (raw.webUrl || defaultWebUrl(raw.apiUrl)).replace(/\/$/, ""),
    apiKey: raw.apiKey.trim(),
  };
}

function isSessionCredentialsFile(raw: unknown): raw is CredentialsFile {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw as CredentialsFile;
  return (
    o.version === 2 &&
    typeof o.session?.apiKey === "string" &&
    Boolean(o.session.apiKey.trim())
  );
}

function isLegacyProfilesFile(raw: unknown): raw is LegacyCredentialsFileV2 {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw as LegacyCredentialsFileV2;
  return (
    o.version === 2 &&
    typeof o.profiles === "object" &&
    o.profiles !== null &&
    !("session" in o)
  );
}

function isV1CredentialsFile(raw: unknown): raw is CliSession {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw as CliSession & { version?: number; session?: unknown };
  if (o.version === 2) {
    return false;
  }
  return Boolean(o.apiUrl?.trim() && o.apiKey?.trim());
}

function sessionFromLegacyProfiles(data: LegacyCredentialsFileV2): CliSession | null {
  const preferred = data.defaultOrgSlug?.trim();
  if (preferred && data.profiles[preferred]?.apiKey?.trim()) {
    return normalizeSession(data.profiles[preferred]);
  }
  for (const profile of Object.values(data.profiles)) {
    if (profile?.apiKey?.trim()) {
      return normalizeSession(profile);
    }
  }
  return null;
}

export function loadCredentialsFile(): CredentialsFile | null {
  const filePath = globalCredentialsPath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (isSessionCredentialsFile(raw)) {
    return {
      version: 2,
      session: normalizeSession(raw.session),
    };
  }
  if (isLegacyProfilesFile(raw)) {
    const session = sessionFromLegacyProfiles(raw);
    if (!session) {
      return null;
    }
    return { version: 2, session };
  }
  if (isV1CredentialsFile(raw)) {
    return { version: 2, session: normalizeSession(raw) };
  }
  return null;
}

export function loadCliSession(): CliSession | null {
  return loadCredentialsFile()?.session ?? null;
}

export function loadGlobalCredentials(): CliSession | null {
  return loadCliSession();
}

export function saveCliSession(session: CliSession) {
  fs.mkdirSync(globalConfigDir(), { recursive: true });
  const file: CredentialsFile = {
    version: 2,
    session: normalizeSession(session),
  };
  fs.writeFileSync(
    globalCredentialsPath(),
    `${JSON.stringify(file, null, 2)}\n`,
  );
}

export function clearAllCredentials() {
  const filePath = globalCredentialsPath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export function clearGlobalCredentials() {
  clearAllCredentials();
}

type ProjectLinkFile = ProjectLink;

export function readProjectLinkFile(
  cwd = process.cwd(),
): ProjectLinkFile | null {
  const filePath = projectLinkPath(cwd);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as ProjectLinkFile;
}

function normalizeProjectLinkDefaultNetwork(
  value: string | undefined,
): typeof PROJECT_LINK_DEFAULT_NETWORK | undefined {
  const raw = value?.trim();
  if (!raw || raw === "operator-mainnet-196" || raw === "operator-mainnet-fork") {
    return raw === "operator-mainnet-196" || raw === "operator-mainnet-fork"
      ? PROJECT_LINK_DEFAULT_NETWORK
      : undefined;
  }
  if (raw === PROJECT_LINK_DEFAULT_NETWORK) {
    return PROJECT_LINK_DEFAULT_NETWORK;
  }
  return undefined;
}

export function loadProjectLink(cwd = process.cwd()): ProjectLink | null {
  const raw = readProjectLinkFile(cwd);
  if (!raw?.projectId?.trim()) {
    return null;
  }
  const orgSlug = raw.orgSlug?.trim();
  return {
    projectId: raw.projectId.trim(),
    defaultNetwork: normalizeProjectLinkDefaultNetwork(raw.defaultNetwork),
    ...(orgSlug ? { orgSlug } : {}),
  };
}

export function saveProjectLink(link: ProjectLink, cwd = process.cwd()) {
  const dir = path.dirname(projectLinkPath(cwd));
  fs.mkdirSync(dir, { recursive: true });
  const defaultNetwork = normalizeProjectLinkDefaultNetwork(link.defaultNetwork);
  const payload = {
    ...link,
    ...(defaultNetwork ? { defaultNetwork } : {}),
  };
  if (!defaultNetwork) {
    delete (payload as { defaultNetwork?: string }).defaultNetwork;
  }
  fs.writeFileSync(projectLinkPath(cwd), `${JSON.stringify(payload, null, 2)}\n`);
}

export function clearProjectLink(cwd = process.cwd()) {
  const filePath = projectLinkPath(cwd);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export function resolveCredentialsFromEnv(): Pick<CliSession, "apiKey"> | null {
  const apiKey = process.env.TAPEHOST_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return { apiKey };
}

export function resolveApiUrlFromEnvOrFile(
  fallback?: CliSession | null,
): string {
  return (
    process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") ||
    fallback?.apiUrl ||
    defaultApiUrl()
  );
}

export function resolveApiUrl(): string {
  return resolveApiUrlFromEnvOrFile(loadCliSession());
}

/** Device login when not in monorepo dev: ignore a stale local session host. */
export function resolveLoginApiUrl(): string {
  const fromEnv = process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "");
  if (fromEnv) {
    return fromEnv;
  }
  const session = loadCliSession();
  const sessionApi = session?.apiUrl?.trim().replace(/\/$/, "") ?? "";
  if (sessionApi && isLocalApiUrl(sessionApi) && !isMonorepoDevCli()) {
    return defaultApiUrl();
  }
  return resolveApiUrlFromEnvOrFile(session);
}

export function resolveLoginWebUrl(apiUrl: string): string {
  const fromEnv = process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "");
  if (fromEnv) {
    return fromEnv;
  }
  const session = loadCliSession();
  const sessionApi = session?.apiUrl?.trim() ?? "";
  if (
    session?.webUrl?.trim() &&
    !(isLocalApiUrl(sessionApi) && !isMonorepoDevCli())
  ) {
    return session.webUrl.trim().replace(/\/$/, "");
  }
  return defaultWebUrl(apiUrl);
}

export function resolveWebUrlFromEnvOrFile(
  fallback?: CliSession | null,
): string {
  return (
    process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "") ||
    fallback?.webUrl ||
    defaultWebUrl(resolveApiUrlFromEnvOrFile(fallback))
  );
}

export function resolveWebUrl(): string {
  return resolveWebUrlFromEnvOrFile(loadCliSession());
}

/** Safari often fails on 127.0.0.1; use localhost for browser-opened URLs. */
export function browserLocalUrl(url: string): string {
  return url.replace(/:\/\/127\.0\.0\.1(?=[:/]|$)/g, "://localhost");
}