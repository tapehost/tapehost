import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type GlobalCredentials = {
	apiUrl: string;
	webUrl: string;
	apiKey: string;
};

export type ProjectLink = {
	projectId: string;
	defaultNetwork?: "operator-testnet-1952" | "operator-mainnet-fork";
};

const globalConfigDir = () =>
	path.join(os.homedir(), ".config", "tapehost");

export const globalCredentialsPath = () =>
	path.join(globalConfigDir(), "credentials.json");

export const projectLinkPath = (cwd = process.cwd()) =>
	path.join(cwd, ".tapehost", "project.json");

export function loadGlobalCredentials(): GlobalCredentials | null {
	const filePath = globalCredentialsPath();
	if (!fs.existsSync(filePath)) {
		return null;
	}
	const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as GlobalCredentials;
	if (!raw.apiUrl?.trim() || !raw.apiKey?.trim()) {
		return null;
	}
	return {
		apiUrl: raw.apiUrl.replace(/\/$/, ""),
		webUrl: (raw.webUrl || defaultWebUrl(raw.apiUrl)).replace(/\/$/, ""),
		apiKey: raw.apiKey.trim(),
	};
}

export function saveGlobalCredentials(creds: GlobalCredentials) {
	fs.mkdirSync(globalConfigDir(), { recursive: true });
	fs.writeFileSync(
		globalCredentialsPath(),
		`${JSON.stringify(
			{
				apiUrl: creds.apiUrl.replace(/\/$/, ""),
				webUrl: creds.webUrl.replace(/\/$/, ""),
				apiKey: creds.apiKey,
			},
			null,
			2,
		)}\n`,
	);
}

export function clearGlobalCredentials() {
	const filePath = globalCredentialsPath();
	if (fs.existsSync(filePath)) {
		fs.unlinkSync(filePath);
	}
}

type ProjectLinkFile = ProjectLink & { applicationId?: string };

export function readProjectLinkFile(
	cwd = process.cwd(),
): ProjectLinkFile | null {
	const filePath = projectLinkPath(cwd);
	if (!fs.existsSync(filePath)) {
		return null;
	}
	return JSON.parse(fs.readFileSync(filePath, "utf8")) as ProjectLinkFile;
}

export function loadProjectLink(cwd = process.cwd()): ProjectLink | null {
	const raw = readProjectLinkFile(cwd);
	if (!raw?.projectId?.trim()) {
		return null;
	}
	return {
		projectId: raw.projectId.trim(),
		defaultNetwork: raw.defaultNetwork,
	};
}

export function saveProjectLink(link: ProjectLink, cwd = process.cwd()) {
	const dir = path.dirname(projectLinkPath(cwd));
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(projectLinkPath(cwd), `${JSON.stringify(link, null, 2)}\n`);
}

export function clearProjectLink(cwd = process.cwd()) {
	const filePath = projectLinkPath(cwd);
	if (fs.existsSync(filePath)) {
		fs.unlinkSync(filePath);
	}
}

export function resolveCredentialsFromEnv():
	| Pick<GlobalCredentials, "apiKey">
	| null {
	const apiKey = process.env.TAPEHOST_API_KEY?.trim();
	if (!apiKey) {
		return null;
	}
	return { apiKey };
}

export function resolveApiUrl(): string {
	return (
		process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") ||
		loadGlobalCredentials()?.apiUrl ||
		"http://localhost:4000"
	);
}

export function resolveWebUrl(): string {
	return (
		process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "") ||
		loadGlobalCredentials()?.webUrl ||
		defaultWebUrl(resolveApiUrl())
	);
}

/** Safari often fails on 127.0.0.1; use localhost for browser-opened URLs. */
export function browserLocalUrl(url: string): string {
	return url.replace(/:\/\/127\.0\.0\.1(?=[:/]|$)/g, "://localhost");
}

function defaultWebUrl(apiUrl: string): string {
	if (apiUrl.includes("127.0.0.1") || apiUrl.includes("localhost")) {
		return "http://localhost:5173";
	}
	return "https://tapehost.com";
}