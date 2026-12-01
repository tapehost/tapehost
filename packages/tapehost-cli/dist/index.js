#!/usr/bin/env node

// src/index.ts
import { defineCommand as defineCommand12, runCommand as runCommand2, runMain } from "citty";

// src/commands/deploy.ts
import * as p3 from "@clack/prompts";
import { defineCommand } from "citty";

// src/lib/config.ts
import fs from "fs";
import os from "os";
import path from "path";
var globalConfigDir = () => path.join(os.homedir(), ".config", "tapehost");
var globalCredentialsPath = () => path.join(globalConfigDir(), "credentials.json");
var projectLinkPath = (cwd = process.cwd()) => path.join(cwd, ".tapehost", "project.json");
function normalizeSession(raw) {
  return {
    apiUrl: raw.apiUrl.replace(/\/$/, ""),
    webUrl: (raw.webUrl || defaultWebUrl(raw.apiUrl)).replace(/\/$/, ""),
    apiKey: raw.apiKey.trim()
  };
}
function isSessionCredentialsFile(raw) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw;
  return o.version === 2 && typeof o.session?.apiKey === "string" && Boolean(o.session.apiKey.trim());
}
function isLegacyProfilesFile(raw) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw;
  return o.version === 2 && typeof o.profiles === "object" && o.profiles !== null && !("session" in o);
}
function isV1CredentialsFile(raw) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const o = raw;
  if (o.version === 2) {
    return false;
  }
  return Boolean(o.apiUrl?.trim() && o.apiKey?.trim());
}
function sessionFromLegacyProfiles(data) {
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
function loadCredentialsFile() {
  const filePath = globalCredentialsPath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (isSessionCredentialsFile(raw)) {
    return {
      version: 2,
      session: normalizeSession(raw.session)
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
function loadCliSession() {
  return loadCredentialsFile()?.session ?? null;
}
function loadGlobalCredentials() {
  return loadCliSession();
}
function saveCliSession(session) {
  fs.mkdirSync(globalConfigDir(), { recursive: true });
  const file = {
    version: 2,
    session: normalizeSession(session)
  };
  fs.writeFileSync(
    globalCredentialsPath(),
    `${JSON.stringify(file, null, 2)}
`
  );
}
function clearAllCredentials() {
  const filePath = globalCredentialsPath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
function readProjectLinkFile(cwd = process.cwd()) {
  const filePath = projectLinkPath(cwd);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}
function loadProjectLink(cwd = process.cwd()) {
  const raw = readProjectLinkFile(cwd);
  if (!raw?.projectId?.trim()) {
    return null;
  }
  return {
    projectId: raw.projectId.trim(),
    defaultNetwork: raw.defaultNetwork
  };
}
function saveProjectLink(link, cwd = process.cwd()) {
  const dir = path.dirname(projectLinkPath(cwd));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(projectLinkPath(cwd), `${JSON.stringify(link, null, 2)}
`);
}
function clearProjectLink(cwd = process.cwd()) {
  const filePath = projectLinkPath(cwd);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
function resolveCredentialsFromEnv() {
  const apiKey = process.env.TAPEHOST_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return { apiKey };
}
function resolveApiUrlFromEnvOrFile(fallback) {
  return process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") || fallback?.apiUrl || "http://localhost:4000";
}
function resolveApiUrl() {
  return resolveApiUrlFromEnvOrFile(loadCliSession());
}
function resolveWebUrlFromEnvOrFile(fallback) {
  return process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "") || fallback?.webUrl || defaultWebUrl(resolveApiUrlFromEnvOrFile(fallback));
}
function resolveWebUrl() {
  return resolveWebUrlFromEnvOrFile(loadCliSession());
}
function browserLocalUrl(url) {
  return url.replace(/:\/\/127\.0\.0\.1(?=[:/]|$)/g, "://localhost");
}
function defaultWebUrl(apiUrl) {
  if (apiUrl.includes("127.0.0.1") || apiUrl.includes("localhost")) {
    return "http://localhost:5173";
  }
  return "https://tapehost.com";
}

// src/lib/dashboard-url.ts
function projectDeploymentsUrl(projectId, webUrl) {
  const base = (webUrl || resolveWebUrl()).replace(/\/$/, "");
  return `${base}/project/${projectId}?tab=deployments`;
}

// src/lib/tape-access-url.ts
function resolveTapeLinkBase() {
  const base = process.env.TAPEHOST_TAPE_LINK_BASE?.trim() || process.env.TAPEHOST_WEB_URL?.trim() || loadGlobalCredentials()?.webUrl || resolveWebUrl();
  return base.replace(/\/$/, "");
}
function absoluteTapeHref(href, webUrl) {
  if (!href?.trim()) {
    return null;
  }
  const path4 = href.trim();
  if (/^https?:\/\//i.test(path4)) {
    return path4;
  }
  const base = webUrl?.replace(/\/$/, "") || resolveTapeLinkBase();
  if (path4.startsWith("/")) {
    return `${base}${path4}`;
  }
  return `${base}/${path4}`;
}

// src/lib/deploy-gas-preflight.ts
import * as p2 from "@clack/prompts";

// src/lib/gas-preflight.ts
function gasPreflightAckFromResult(result, proceedDespiteLowBalance) {
  const digest = result.estimate.estimateDigest;
  if (!digest) {
    throw new Error("Gas preflight missing estimate digest");
  }
  return {
    estimateDigest: digest,
    proceedDespiteLowBalance
  };
}
function shouldBlockDeployWithoutAck(result) {
  if (result.estimate.status === "unavailable") {
    return true;
  }
  return result.requiresAcknowledgement === true;
}

// src/lib/print-gas-preflight.ts
import * as p from "@clack/prompts";

// src/lib/format-okb-wei.ts
var WEI_PER_OKB = 10n ** 18n;
function formatOkbWei(balanceWei) {
  const wei = BigInt(balanceWei);
  const whole = wei / WEI_PER_OKB;
  const frac = wei % WEI_PER_OKB;
  if (frac === 0n) {
    return whole.toString();
  }
  const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
  return `${whole}.${fracStr}`;
}
function weiLabel(wei, symbol) {
  if (wei == null) {
    return "Unavailable";
  }
  return `${formatOkbWei(wei)} ${symbol}`;
}

// src/lib/print-gas-preflight.ts
function row(label, value) {
  p.log.message(`  ${label.padEnd(32)} ${value}`);
}
function printDeploymentGasPreflight(preflight) {
  const estimate = preflight.estimate;
  const balance = preflight.balance;
  const symbol = estimate.nativeSymbol ?? "OKB";
  const belowMinimum = preflight.warnBelowMinimum === true;
  p.log.step("Deploy cost estimate");
  if (estimate.status === "unavailable") {
    p.log.warn("Gas cost estimate is unavailable. Try again before deploying.");
    return;
  }
  row("Network", estimate.networkName ?? "\u2014");
  if (estimate.chainId != null) {
    row("Chain ID", String(estimate.chainId));
  }
  row(
    "Current operator balance",
    balance?.status === "ok" && balance.balanceWei != null ? weiLabel(balance.balanceWei, symbol) : "Unavailable"
  );
  if (preflight.warnRecommended) {
    row(
      "Recommended operator balance",
      weiLabel(estimate.recommendedBalanceWei, symbol)
    );
  }
  row("Estimated gas cost", weiLabel(estimate.estimatedGasCostWei, symbol));
  if (estimate.protocolFeeWei && BigInt(estimate.protocolFeeWei) > 0n) {
    row(
      "DomainBinding protocol fee",
      weiLabel(estimate.protocolFeeWei, symbol)
    );
  }
  row("Estimated minimum total", weiLabel(estimate.estimatedMinCostWei, symbol));
  if (preflight.warnRecommended) {
    const shortfall = belowMinimum ? preflight.shortfallMinWei : preflight.shortfallWei;
    if (shortfall != null) {
      row("Estimated shortfall", weiLabel(shortfall, symbol));
    }
  }
  row(
    "Expected transactions",
    estimate.transactionCount != null ? String(estimate.transactionCount) : "\u2014"
  );
  if (belowMinimum) {
    p.log.warn(
      "Balance is below the estimated minimum \u2014 publishing may fail partway through."
    );
  } else if (preflight.warnRecommended) {
    p.log.warn(
      "Balance is below recommended \u2014 publish may stop after some transactions succeed."
    );
  }
}
function lowBalanceConfirmMessage(operatorFundUrl) {
  return `Top up: ${operatorFundUrl}
Or run \`tapehost operator\` for address and balances.

Continue anyway?`;
}

// src/lib/deploy-gas-preflight.ts
async function runDeployGasPreflight(client, input) {
  const operatorFundUrl = `${input.webUrl?.replace(/\/$/, "") || resolveWebUrl()}/operator`;
  let preflight;
  try {
    preflight = await client.deploymentGas.preflight.mutate({
      projectId: input.projectId,
      networkProfile: input.networkProfile
    });
  } catch (error) {
    p2.cancel(
      error instanceof Error ? error.message : "Gas preflight failed"
    );
    process.exit(1);
  }
  printDeploymentGasPreflight(preflight);
  if (preflight.estimate.status === "unavailable") {
    p2.cancel("Gas estimate unavailable. Try again later.");
    process.exit(1);
  }
  let acknowledgedLowBalance = false;
  if (shouldBlockDeployWithoutAck(preflight)) {
    const ok = await p2.confirm({
      message: lowBalanceConfirmMessage(operatorFundUrl)
    });
    if (p2.isCancel(ok) || !ok) {
      p2.cancel("Cancelled");
      process.exit(0);
    }
    acknowledgedLowBalance = true;
  }
  preflight = await client.deploymentGas.preflight.mutate({
    projectId: input.projectId,
    networkProfile: input.networkProfile,
    proceedDespiteLowBalance: acknowledgedLowBalance || void 0
  });
  printDeploymentGasPreflight(preflight);
  if (preflight.estimate.status === "unavailable") {
    p2.cancel("Gas estimate unavailable. Try again later.");
    process.exit(1);
  }
  if (shouldBlockDeployWithoutAck(preflight) && !acknowledgedLowBalance) {
    const ok = await p2.confirm({
      message: lowBalanceConfirmMessage(operatorFundUrl)
    });
    if (p2.isCancel(ok) || !ok) {
      p2.cancel("Cancelled");
      process.exit(0);
    }
    acknowledgedLowBalance = true;
    preflight = await client.deploymentGas.preflight.mutate({
      projectId: input.projectId,
      networkProfile: input.networkProfile,
      proceedDespiteLowBalance: true
    });
    printDeploymentGasPreflight(preflight);
    if (preflight.estimate.status === "unavailable") {
      p2.cancel("Gas estimate unavailable. Try again later.");
      process.exit(1);
    }
  }
  return {
    preflight,
    gasPreflightAck: gasPreflightAckFromResult(
      preflight,
      acknowledgedLowBalance
    )
  };
}

// src/lib/find-new-deployment.ts
import { TRPCClientError } from "@trpc/client";
var terminal = /* @__PURE__ */ new Set(["done", "error", "cancelled"]);
var isTransientAuthError = (error) => {
  if (!(error instanceof TRPCClientError)) {
    return false;
  }
  const code = error.data?.code;
  if (code === "UNAUTHORIZED" || code === "TOO_MANY_REQUESTS") {
    return true;
  }
  const message = error.message ?? "";
  if (message === "UNAUTHORIZED") {
    return true;
  }
  return /unauthorized/i.test(message);
};
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var authBackoffMs = (n) => Math.min(1e3 * n, 8e3);
async function findNewestDeploymentAfter(client, projectId, previousTopId) {
  const deadline = Date.now() + 6e4;
  let authBlips = 0;
  while (Date.now() < deadline) {
    try {
      const list = await client.deployment.allByProject.query({ projectId });
      authBlips = 0;
      const top = list[0];
      if (top && top.deploymentId !== previousTopId) {
        return top.deploymentId;
      }
    } catch (error) {
      if (isTransientAuthError(error)) {
        authBlips += 1;
        await sleep(authBackoffMs(authBlips));
        continue;
      }
      throw error;
    }
    await sleep(800);
  }
  throw new Error("Timed out waiting for deployment to appear in queue");
}
async function waitForDeploymentById(client, deploymentId, projectId, opts) {
  const pollMs = 2500;
  const timeoutMs = 45 * 60 * 1e3;
  const started = Date.now();
  let afterSeq = 0;
  let authBlips = 0;
  while (Date.now() - started < timeoutMs) {
    try {
      const list = await client.deployment.allByProject.query({ projectId });
      const row2 = list.find((d) => d.deploymentId === deploymentId);
      if (!row2) {
        throw new Error("Deployment not found");
      }
      if (opts.showLogs) {
        try {
          const poll = await client.deployment.pollLogs.query({
            deploymentId,
            afterSeq
          });
          for (const line of poll.lines) {
            opts.onLogLine?.(line.chunk);
          }
          afterSeq = poll.lastSeq;
        } catch (error) {
          if (!isTransientAuthError(error)) {
            throw error;
          }
          authBlips += 1;
          opts.onAuthBlip?.();
          await sleep(authBackoffMs(authBlips));
        }
      }
      const status = row2.status;
      if (terminal.has(status)) {
        return {
          status,
          errorMessage: "errorMessage" in row2 && typeof row2.errorMessage === "string" ? row2.errorMessage : null
        };
      }
      authBlips = 0;
    } catch (error) {
      if (isTransientAuthError(error)) {
        authBlips += 1;
        opts.onAuthBlip?.();
        await sleep(authBackoffMs(authBlips));
        continue;
      }
      throw error;
    }
    await sleep(pollMs);
  }
  throw new Error("Deployment timed out");
}

// src/commands/deploy.ts
import fs4 from "fs";

// src/lib/ensure-project-link.ts
import path2 from "path";
function isStaleProjectLinkError(error) {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return msg.includes("do not have access to this project") || msg.includes("project not found") || msg.includes("not authorized");
}
async function ensureProjectLink(client, cwd = process.cwd()) {
  let existing = loadProjectLink(cwd);
  if (existing) {
    try {
      await client.project.one.query({ projectId: existing.projectId });
      return existing;
    } catch (error) {
      if (!isStaleProjectLinkError(error)) {
        throw error;
      }
      clearProjectLink(cwd);
    }
  }
  const folderName = path2.basename(cwd);
  const name = folderName || "app";
  const created = await client.project.ensureCliProject.mutate({
    name,
    buildPath: "/"
  });
  const link = {
    projectId: created.projectId,
    defaultNetwork: "operator-testnet-1952"
  };
  saveProjectLink(link, cwd);
  return link;
}

// src/lib/trpc.ts
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
var TAPEHOST_ORG_SLUG_HEADER = "x-tapehost-org-slug";
function resolveApiKey() {
  const fromEnv = resolveCredentialsFromEnv()?.apiKey;
  if (fromEnv) {
    return fromEnv;
  }
  const stored = loadCliSession()?.apiKey;
  if (!stored) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY."
    );
  }
  return stored;
}
function hasAuthCredentials() {
  if (resolveCredentialsFromEnv()?.apiKey) {
    return true;
  }
  return Boolean(loadCliSession()?.apiKey?.trim());
}
function createTapehostClient(options) {
  const apiUrl = (options?.apiUrl || process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") || loadCliSession()?.apiUrl || "http://localhost:4000").replace(/\/$/, "");
  const apiKey = options?.apiKey || resolveCredentialsFromEnv()?.apiKey || loadCliSession()?.apiKey;
  if (!apiKey?.trim()) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY."
    );
  }
  const orgSlug2 = options?.orgSlug?.trim();
  return createTRPCClient({
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        headers: () => {
          const headers = {
            "x-api-key": apiKey.trim()
          };
          if (orgSlug2) {
            headers[TAPEHOST_ORG_SLUG_HEADER] = orgSlug2;
          }
          return headers;
        },
        transformer: superjson
      })
    ]
  });
}

// src/lib/org-context.ts
var ORG_ARGS = {
  org: {
    type: "string",
    description: "Organization slug (override; default is starred org in dashboard)",
    required: false
  }
};
function resolveOrgSlugFromArgs(args) {
  const fromArg = typeof args.org === "string" ? args.org.trim() : "";
  if (fromArg) {
    return fromArg;
  }
  const fromEnv = process.env.TAPEHOST_ORG?.trim();
  return fromEnv || void 0;
}
function orgSlugKey(org) {
  return org.slug?.trim() || org.id;
}
function slugMatches(requested, org) {
  const key = orgSlugKey(org);
  return requested === key || requested === org.slug?.trim() || requested === org.id;
}
async function resolveActiveOrg(client, requestedSlug) {
  const org = await client.organization.active.query();
  if (!org) {
    throw new Error(
      requestedSlug ? `You are not a member of organization "${requestedSlug}", or it does not exist.` : "No organization for this account. Join or create an organization in the dashboard, or star a default org."
    );
  }
  const orgSlug2 = orgSlugKey(org);
  if (requestedSlug && !slugMatches(requestedSlug, org)) {
    throw new Error(
      `You are not a member of organization "${requestedSlug}" (resolved: "${orgSlug2}").`
    );
  }
  return { orgSlug: orgSlug2, organizationId: org.id };
}
function resolveSession() {
  const envKey = process.env.TAPEHOST_API_KEY?.trim();
  if (envKey) {
    const session2 = loadCliSession();
    return {
      apiUrl: resolveApiUrlFromEnvOrFile(session2),
      webUrl: resolveWebUrlFromEnvOrFile(session2),
      apiKey: envKey
    };
  }
  const session = loadCliSession();
  if (!session) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY."
    );
  }
  return session;
}
async function resolveTapehostContext(input) {
  const session = resolveSession();
  const requestedSlug = input.orgSlug?.trim();
  const client = createTapehostClient({
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
    orgSlug: requestedSlug
  });
  const { orgSlug: orgSlug2, organizationId } = await resolveActiveOrg(
    client,
    requestedSlug
  );
  return {
    client,
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
    webUrl: session.webUrl,
    orgSlug: orgSlug2,
    organizationId
  };
}
async function assertLinkedProjectInOrg(client, projectId, expectedOrgSlug) {
  const project = await client.project.one.query({ projectId });
  const org = await client.organization.active.query();
  if (!org) {
    return;
  }
  const projectOrgId = project.organizationId?.trim() || org.id;
  if (projectOrgId !== org.id) {
    const slug = orgSlugKey(org);
    throw new Error(
      `Linked project does not belong to organization "${expectedOrgSlug}" (active: "${slug}"). Run \`tapehost link --org ${slug}\` or switch org.`
    );
  }
}

// src/lib/project-zip.ts
import { execFile } from "child_process";
import fs2 from "fs";
import os2 from "os";
import path3 from "path";
import { promisify } from "util";
var execFileAsync = promisify(execFile);
var DEFAULT_IGNORE = /* @__PURE__ */ new Set([
  ".git",
  ".tapehost",
  "node_modules",
  ".next",
  "dist",
  ".vercel",
  ".cursor"
]);
function loadIgnoreExtra(cwd) {
  const file = path3.join(cwd, ".tapehostignore");
  if (!fs2.existsSync(file)) {
    return /* @__PURE__ */ new Set();
  }
  const lines = fs2.readFileSync(file, "utf8").split("\n");
  const out = /* @__PURE__ */ new Set();
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith("#")) {
      continue;
    }
    out.add(t.replace(/\/$/, ""));
  }
  return out;
}
async function zipProjectDirectory(cwd = process.cwd()) {
  const ignore = /* @__PURE__ */ new Set([...DEFAULT_IGNORE, ...loadIgnoreExtra(cwd)]);
  const tmpZip = path3.join(
    os2.tmpdir(),
    `tapehost-deploy-${Date.now()}.zip`
  );
  const excludes = [...ignore].flatMap((entry) => ["-x", `${entry}/*`, entry]);
  await execFileAsync(
    "zip",
    ["-r", "-q", tmpZip, ".", ...excludes],
    { cwd, maxBuffer: 64 * 1024 * 1024 }
  );
  const stat = fs2.statSync(tmpZip);
  if (stat.size === 0) {
    throw new Error("Project zip is empty");
  }
  return tmpZip;
}

// src/lib/upload-cli-source.ts
import fs3 from "fs";
async function uploadCliSource(deploymentId, zipPath, auth) {
  const apiUrl = (auth?.apiUrl || resolveApiUrl()).replace(/\/$/, "");
  const apiKey = auth?.apiKey || resolveApiKey();
  const orgSlug2 = auth?.orgSlug?.trim();
  const body = fs3.readFileSync(zipPath);
  const headers = {
    "x-api-key": apiKey,
    "content-type": "application/zip"
  };
  if (orgSlug2) {
    headers[TAPEHOST_ORG_SLUG_HEADER] = orgSlug2;
  }
  const res = await fetch(`${apiUrl}/api/cli/deploy/${deploymentId}/source`, {
    method: "PUT",
    headers,
    body
  });
  if (!res.ok) {
    const text3 = await res.text();
    let message = text3;
    try {
      const json = JSON.parse(text3);
      message = json.message ?? text3;
    } catch {
    }
    throw new Error(message || `Upload failed (${res.status})`);
  }
}

// src/lib/stderr-status.ts
var FRAMES = ["\u280B", "\u2819", "\u2839", "\u2838", "\u283C", "\u2834", "\u2826", "\u2827", "\u2807", "\u280F"];
function createStderrStatus(initialLabel) {
  let label = initialLabel;
  let frame = 0;
  let timer = null;
  let active = false;
  const draw = () => {
    if (!active) {
      return;
    }
    const glyph = FRAMES[frame % FRAMES.length];
    frame += 1;
    process.stderr.write(`\r\x1B[K${glyph} ${label}`);
  };
  return {
    start() {
      if (active) {
        return;
      }
      active = true;
      draw();
      timer = setInterval(draw, 80);
    },
    setLabel(next) {
      label = next;
    },
    /** Call immediately before writing a log line to stdout. */
    beforeLogLine() {
      if (!active) {
        return;
      }
      process.stderr.write("\r\x1B[K");
    },
    /** Redraw spinner on the line after a log line (bottom of output). */
    afterLogLine() {
      if (!active) {
        return;
      }
      draw();
    },
    stop(finalMessage) {
      active = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (finalMessage) {
        process.stderr.write(`\r\x1B[K${finalMessage}
`);
      } else {
        process.stderr.write("\r\x1B[K");
      }
    }
  };
}

// src/commands/deploy.ts
var deployCommand = defineCommand({
  meta: {
    description: "Deploy this directory (CLI upload or linked GitHub project)"
  },
  args: {
    ...ORG_ARGS,
    prod: {
      type: "boolean",
      description: "Deploy to mainnet profile",
      default: false
    },
    logs: {
      type: "boolean",
      description: "Stream build logs in the terminal",
      default: false
    }
  },
  async run({ args }) {
    const ctx = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const { client, webUrl, orgSlug: orgSlug2, apiUrl, apiKey } = ctx;
    const link = await ensureProjectLink(client);
    await assertLinkedProjectInOrg(client, link.projectId, orgSlug2);
    const project = await client.project.one.query({
      projectId: link.projectId
    });
    const useCliSource = project.sourceType === "cli";
    if (useCliSource && args.prod) {
      p3.cancel("CLI directory deploy is testnet-only for now. Omit --prod.");
      process.exit(1);
    }
    const networks = await client.deployment.listDeploymentNetworks.query();
    const networkProfile = args.prod ? "operator-mainnet-fork" : "operator-testnet-1952";
    const allowed = networks.some((n) => n.networkProfile === networkProfile);
    if (!allowed) {
      p3.cancel(
        args.prod ? "Mainnet deploy is not enabled on this host." : "Testnet deploy is not available."
      );
      process.exit(1);
    }
    if (args.prod) {
      const ok = await p3.confirm({
        message: "Deploy to mainnet? This can incur real OKB gas fees on X Layer."
      });
      if (p3.isCancel(ok) || !ok) {
        p3.cancel("Cancelled");
        process.exit(0);
      }
    }
    const before = await client.deployment.allByProject.query({
      projectId: link.projectId
    });
    const previousTopId = before[0]?.deploymentId ?? null;
    const { gasPreflightAck } = await runDeployGasPreflight(client, {
      projectId: link.projectId,
      networkProfile,
      webUrl
    });
    const useRedeploy = !useCliSource && before.some((d) => d.status === "done");
    p3.intro(args.prod ? "Deploy (mainnet)" : "Deploy (testnet)");
    const spinner5 = p3.spinner();
    let deploymentId;
    if (useCliSource) {
      spinner5.start("Reserving deployment\u2026");
      const reserved = await client.project.reserveCliDeploy.mutate({
        projectId: link.projectId,
        networkProfile,
        gasPreflightAck
      });
      deploymentId = reserved.deploymentId;
      spinner5.stop("Packing source\u2026");
      const packSpinner = p3.spinner();
      packSpinner.start("Creating zip\u2026");
      const zipPath = await zipProjectDirectory();
      try {
        packSpinner.stop("Uploading\u2026");
        const uploadSpinner = p3.spinner();
        uploadSpinner.start("Uploading source\u2026");
        await uploadCliSource(deploymentId, zipPath, {
          apiUrl,
          apiKey,
          orgSlug: resolveOrgSlugFromArgs(args)
        });
        uploadSpinner.stop("Queueing build\u2026");
        await client.project.commitCliDeploy.mutate({
          projectId: link.projectId,
          deploymentId,
          gasPreflightAck,
          networkProfile
        });
      } finally {
        fs4.unlink(zipPath, () => void 0);
      }
    } else {
      spinner5.start("Starting deployment\u2026");
      if (useRedeploy) {
        await client.project.redeploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck
        });
      } else {
        await client.project.deploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck
        });
      }
      spinner5.stop("Deployment queued");
      deploymentId = await findNewestDeploymentAfter(
        client,
        link.projectId,
        previousTopId
      );
    }
    p3.log.success("Deployment queued");
    const dash = projectDeploymentsUrl(link.projectId, webUrl);
    p3.log.info(`Dashboard: ${dash}`);
    p3.log.info(`Deployment: ${deploymentId}`);
    if (!args.logs) {
      p3.log.message(
        "Live logs: open the dashboard, or use `tapehost deploy --logs`."
      );
    }
    if (args.logs) {
      p3.log.step("Build logs");
      const buildStatus = createStderrStatus("Building\u2026");
      buildStatus.start();
      let result2;
      try {
        result2 = await waitForDeploymentById(
          client,
          deploymentId,
          link.projectId,
          {
            showLogs: true,
            onLogLine: (line) => {
              buildStatus.setLabel("Building\u2026");
              buildStatus.beforeLogLine();
              process.stdout.write(`${line}
`);
              buildStatus.afterLogLine();
            },
            onAuthBlip: () => buildStatus.setLabel("Building\u2026 (reconnecting)")
          }
        );
      } finally {
        buildStatus.stop();
      }
      if (result2.status === "done") {
        p3.log.success("Deployment complete");
      } else {
        p3.log.warn(`Deployment ${result2.status}`);
      }
      finishDeploy(
        client,
        link.projectId,
        deploymentId,
        networkProfile,
        result2.status,
        webUrl,
        { skipIds: true }
      );
      if (result2.status === "error") {
        p3.cancel(result2.errorMessage || "Deployment failed");
        process.exit(1);
      }
      return;
    }
    const waitSpinner = p3.spinner();
    waitSpinner.start("Waiting for completion\u2026");
    const result = await waitForDeploymentById(
      client,
      deploymentId,
      link.projectId,
      {}
    );
    waitSpinner.stop(
      result.status === "done" ? "Deployment complete" : `Deployment ${result.status}`
    );
    await finishDeploy(
      client,
      link.projectId,
      deploymentId,
      networkProfile,
      result.status,
      webUrl,
      { skipIds: true }
    );
    if (result.status === "error") {
      p3.cancel(result.errorMessage || "Deployment failed");
      process.exit(1);
    }
  }
});
async function finishDeploy(client, projectId, deploymentId, networkProfile, status, webUrl, opts) {
  if (!opts?.skipIds) {
    p3.log.info(`Dashboard: ${projectDeploymentsUrl(projectId, webUrl)}`);
    p3.log.info(`Deployment: ${deploymentId}`);
  }
  p3.log.info(`Network: ${networkProfile}`);
  p3.log.info(`Status: ${status}`);
  if (status === "done") {
    try {
      const access = await client.deployment.tapeAccess.query({ deploymentId });
      const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
      const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
      if (tapeLink) {
        p3.log.success(`Tape URL: ${tapeLink}`);
      } else if (viewerLink) {
        p3.log.success(`Viewer: ${viewerLink}`);
      }
    } catch {
    }
  }
  p3.outro("");
}

// src/commands/deployments.ts
import * as p5 from "@clack/prompts";
import { defineCommand as defineCommand2 } from "citty";

// src/lib/require-project-link.ts
import * as p4 from "@clack/prompts";
function requireProjectLink() {
  const link = loadProjectLink();
  if (link) {
    return link;
  }
  p4.cancel("This directory is not linked to Tapehost.");
  p4.log.info("Run `tapehost link` to pick a project, or `tapehost init` to create one.");
  process.exit(1);
}

// src/commands/deployments.ts
var deploymentsCommand = defineCommand2({
  meta: { description: "List deployments for the linked application" },
  args: {
    ...ORG_ARGS
  },
  async run({ args }) {
    const { client, orgSlug: orgSlug2 } = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const link = requireProjectLink();
    await assertLinkedProjectInOrg(client, link.projectId, orgSlug2);
    const list = await client.deployment.allByProject.query({
      projectId: link.projectId
    });
    if (list.length === 0) {
      p5.outro("No deployments yet.");
      return;
    }
    p5.intro("Deployments");
    const rows = list.slice(0, 20).map((d) => ({
      id: d.deploymentId.slice(0, 8),
      status: d.status,
      title: (d.title || "").slice(0, 40),
      created: d.createdAt?.slice(0, 19) ?? ""
    }));
    console.table(rows);
    p5.outro("");
  }
});

// src/commands/init.ts
import * as p6 from "@clack/prompts";
import open from "open";
import { defineCommand as defineCommand3 } from "citty";
var initCommand = defineCommand3({
  meta: { description: "Create a serverless DeWEB project and link this directory" },
  args: {
    ...ORG_ARGS
  },
  async run({ args }) {
    p6.log.info(
      "Tip: run `tapehost deploy` from your app folder to publish without Git first."
    );
    const { client, webUrl } = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const providers = await client.github.githubProviders.query();
    if (providers.length === 0) {
      p6.log.warn("No GitHub account connected.");
      const connect = await client.github.connectPlatformGithub.mutate({
        additionalInstallation: true
      });
      if (connect.installUrl) {
        p6.log.info(`Open to connect GitHub:
${connect.installUrl}`);
        await open(connect.installUrl).catch(() => void 0);
      }
      p6.cancel("Connect GitHub in the dashboard, then run `tapehost init` again.");
      process.exit(1);
    }
    const githubId = await p6.select({
      message: "GitHub account",
      options: providers.map((g) => ({
        value: g.githubId,
        label: g.gitProvider?.name || g.githubId
      }))
    });
    if (p6.isCancel(githubId)) {
      p6.cancel("Cancelled");
      process.exit(0);
    }
    const repos = await client.github.getGithubRepositories.query({
      githubId: String(githubId)
    });
    if (repos.length === 0) {
      p6.cancel("No repositories found for this installation.");
      process.exit(1);
    }
    const repo = await p6.select({
      message: "Repository",
      options: repos.map((r) => ({
        value: r.full_name,
        label: r.full_name
      }))
    });
    if (p6.isCancel(repo)) {
      p6.cancel("Cancelled");
      process.exit(0);
    }
    const [owner, name] = String(repo).split("/");
    const repoMeta = repos.find((r) => r.full_name === repo);
    const defaultBranch = repoMeta?.default_branch || "main";
    const branches = await client.github.getGithubBranches.query({
      githubId: String(githubId),
      owner,
      repo: name
    });
    const branchNames = branches.length > 0 ? branches.map((b) => typeof b === "string" ? b : b.name) : [defaultBranch];
    const branch = await p6.select({
      message: "Branch",
      options: branchNames.map((b) => ({
        value: b,
        label: b
      }))
    });
    if (p6.isCancel(branch)) {
      p6.cancel("Cancelled");
      process.exit(0);
    }
    const projectName = await p6.text({
      message: "Project name",
      placeholder: name,
      defaultValue: name,
      validate: (v) => v?.trim() ? void 0 : "Required"
    });
    if (p6.isCancel(projectName)) {
      p6.cancel("Cancelled");
      process.exit(0);
    }
    const buildPath = await p6.text({
      message: "Root directory",
      placeholder: "/",
      defaultValue: "/"
    });
    if (p6.isCancel(buildPath)) {
      p6.cancel("Cancelled");
      process.exit(0);
    }
    const spinner5 = p6.spinner();
    spinner5.start("Creating project\u2026");
    const created = await client.project.create.mutate({
      name: String(projectName).trim(),
      description: "",
      tapeoutServiceKind: "deweb_frontend"
    });
    const projectId = created.project.projectId;
    await client.project.saveGithub.mutate({
      projectId,
      githubId: String(githubId),
      owner,
      repository: name,
      branch: String(branch),
      buildPath: String(buildPath || "/"),
      watchPaths: [],
      triggerType: "push",
      enableSubmodules: false
    });
    saveProjectLink({
      projectId,
      defaultNetwork: "operator-testnet-1952"
    });
    spinner5.stop("Project created");
    p6.log.success(`Dashboard: ${webUrl}/project/${projectId}?tab=deployments`);
    p6.outro(
      `Linked ${String(projectName).trim()}. Run \`tapehost deploy\` to publish from GitHub.`
    );
  }
});

// src/commands/inspect.ts
import * as p7 from "@clack/prompts";
import { defineCommand as defineCommand4 } from "citty";
var inspectCommand = defineCommand4({
  meta: { description: "Inspect a deployment" },
  args: {
    ...ORG_ARGS,
    deploymentId: {
      type: "positional",
      description: "Deployment ID",
      required: true
    }
  },
  async run({ args }) {
    const { client, orgSlug: orgSlug2, webUrl } = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const link = requireProjectLink();
    await assertLinkedProjectInOrg(client, link.projectId, orgSlug2);
    const deploymentId = String(args.deploymentId);
    const list = await client.deployment.allByProject.query({
      projectId: link.projectId
    });
    const row2 = list.find(
      (d) => d.deploymentId === deploymentId || d.deploymentId.startsWith(deploymentId)
    );
    if (!row2) {
      p7.cancel("Deployment not found for linked application.");
      process.exit(1);
    }
    p7.intro(row2.deploymentId);
    p7.log.info(`Status: ${row2.status}`);
    if (row2.title) p7.log.info(`Title: ${row2.title}`);
    if (row2.createdAt) p7.log.info(`Created: ${row2.createdAt}`);
    if (row2.networkProfile) p7.log.info(`Network: ${row2.networkProfile}`);
    if (row2.status === "done") {
      const access = await client.deployment.tapeAccess.query({
        deploymentId: row2.deploymentId
      });
      const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
      const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
      if (tapeLink) p7.log.success(`Tape URL: ${tapeLink}`);
      if (viewerLink) {
        p7.log.info(`Viewer: ${viewerLink}`);
      }
    }
    if (row2.errorMessage) {
      p7.log.warn(row2.errorMessage);
    }
    p7.outro("");
  }
});

// src/commands/link.ts
import * as p8 from "@clack/prompts";
import { defineCommand as defineCommand5 } from "citty";

// src/lib/list-linkable-apps.ts
function sourceLabelForProject(project) {
  if (project.sourceType === "cli") {
    return "CLI";
  }
  if (project.sourceType === "github" && project.owner && project.repository) {
    return `${project.owner}/${project.repository}`;
  }
  return project.sourceType?.trim() || "project";
}
async function listLinkableProjects(client) {
  const projects = await client.project.all.query();
  const out = [];
  for (const project of projects) {
    out.push({
      projectId: project.projectId,
      projectName: project.name,
      sourceLabel: sourceLabelForProject(
        project
      )
    });
  }
  return out;
}

// src/commands/link.ts
var MANUAL_ID = "__manual_project_id__";
async function linkProject(client, projectId, existing) {
  const trimmed = projectId.trim();
  await client.project.one.query({ projectId: trimmed });
  const link = {
    projectId: trimmed,
    defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952"
  };
  saveProjectLink(link);
  const project = await client.project.one.query({ projectId: trimmed });
  p8.outro(`Linked ${project.name} (${trimmed})`);
}
var linkCommand = defineCommand5({
  meta: { description: "Link directory to a Tapehost project" },
  args: {
    ...ORG_ARGS,
    projectId: {
      type: "positional",
      description: "Project ID (skips interactive picker)",
      required: false
    }
  },
  async run({ args }) {
    const { client } = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const existing = loadProjectLink();
    p8.intro("Link project");
    const positionalId = typeof args.projectId === "string" ? args.projectId.trim() : "";
    if (positionalId) {
      await linkProject(client, positionalId, existing);
      return;
    }
    const projects = await listLinkableProjects(client);
    if (projects.length === 0) {
      p8.log.warn("No projects in this organization.");
      p8.log.info(
        "Create one with `tapehost init` or in the dashboard, then run `tapehost link` again."
      );
      p8.cancel("Nothing to link");
      process.exit(1);
    }
    const picked = await p8.select({
      message: "Project to link",
      options: [
        ...projects.map((row2) => ({
          value: row2.projectId,
          label: row2.projectName,
          hint: row2.sourceLabel
        })),
        {
          value: MANUAL_ID,
          label: "Enter project ID manually"
        }
      ]
    });
    if (p8.isCancel(picked)) {
      p8.cancel("Cancelled");
      process.exit(0);
    }
    if (picked === MANUAL_ID) {
      const projectId = await p8.text({
        message: "Project ID",
        placeholder: existing?.projectId,
        initialValue: existing?.projectId,
        validate: (v) => v?.trim() ? void 0 : "Required"
      });
      if (p8.isCancel(projectId)) {
        p8.cancel("Cancelled");
        process.exit(0);
      }
      await linkProject(client, String(projectId), existing);
      return;
    }
    const match = projects.find((row2) => row2.projectId === picked);
    if (match) {
      const link = {
        projectId: match.projectId,
        defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952"
      };
      saveProjectLink(link);
      p8.outro(`Linked ${match.projectName} (${match.projectId})`);
      return;
    }
    await linkProject(client, String(picked), existing);
  }
});

// src/commands/login.ts
import * as p9 from "@clack/prompts";
import open2 from "open";
import { defineCommand as defineCommand6 } from "citty";

// src/lib/device-auth.ts
async function createDeviceSession(apiUrl = resolveApiUrl()) {
  const res = await fetch(`${apiUrl}/api/cli/device`, { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Device login failed (${res.status})`);
  }
  return res.json();
}
async function pollDeviceSession(code, apiUrl = resolveApiUrl()) {
  const res = await fetch(
    `${apiUrl}/api/cli/device/${encodeURIComponent(code)}`
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Device poll failed (${res.status})`);
  }
  return res.json();
}
async function pollUntilDeviceComplete(code, apiUrl = resolveApiUrl()) {
  const deadline = Date.now() + 10 * 60 * 1e3;
  while (Date.now() < deadline) {
    const result = await pollDeviceSession(code, apiUrl);
    if (result.status !== "pending") {
      return result;
    }
    await new Promise((r) => setTimeout(r, 2e3));
  }
  throw new Error("Login timed out waiting for browser authorization");
}

// src/commands/login.ts
var loginCommand = defineCommand6({
  meta: { description: "Sign in via browser" },
  async run() {
    const apiUrl = resolveApiUrl();
    const webUrl = resolveWebUrl();
    p9.intro("Tapehost login");
    const device = await createDeviceSession(apiUrl);
    const authUrl = browserLocalUrl(
      device.pollUrl.startsWith("http") ? device.pollUrl : `${webUrl}${device.pollUrl.startsWith("/") ? device.pollUrl : `/${device.pollUrl}`}`
    );
    p9.log.info(
      `Opening browser to sign in and link the CLI.
If it does not open, visit:
${authUrl}`
    );
    await open2(authUrl).catch(() => void 0);
    const spinner5 = p9.spinner();
    spinner5.start("Waiting for authorization\u2026");
    const result = await pollUntilDeviceComplete(device.code, apiUrl);
    if (result.status === "expired") {
      spinner5.stop("Login expired");
      p9.cancel("Code expired \u2014 run `tapehost login` again.");
      process.exit(1);
    }
    if (result.status !== "completed") {
      spinner5.stop("Login failed");
      p9.cancel("Authorization failed.");
      process.exit(1);
    }
    const completedApiUrl = result.apiUrl.replace(/\/$/, "");
    const completedWebUrl = browserLocalUrl(
      result.webUrl || webUrl
    ).replace(/\/$/, "");
    saveCliSession({
      apiUrl: completedApiUrl,
      webUrl: completedWebUrl,
      apiKey: result.apiKey
    });
    const client = createTapehostClient({
      apiUrl: completedApiUrl,
      apiKey: result.apiKey
    });
    const profile = await client.user.get.query();
    spinner5.stop("Logged in");
    const email = profile?.user?.email ?? profile?.user?.primaryWalletAddress;
    p9.outro(email ? `Signed in as ${email}` : "Signed in");
  }
});

// src/commands/logout.ts
import * as p10 from "@clack/prompts";
import { defineCommand as defineCommand7 } from "citty";
var logoutCommand = defineCommand7({
  meta: { description: "Clear local credentials" },
  run() {
    clearAllCredentials();
    p10.outro("Logged out");
  }
});

// src/commands/operator.ts
import * as p11 from "@clack/prompts";
import { defineCommand as defineCommand8 } from "citty";
var operatorCommand = defineCommand8({
  meta: {
    description: "Show publishing (operator) wallet address and on-chain balances"
  },
  args: {
    ...ORG_ARGS,
    json: {
      type: "boolean",
      description: "Output JSON",
      default: false
    }
  },
  async run({ args }) {
    if (!hasAuthCredentials()) {
      p11.log.message("Not signed in.");
      p11.log.info(
        `Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`
      );
      process.exit(1);
    }
    const { client, webUrl } = await resolveTapehostContext({
      orgSlug: resolveOrgSlugFromArgs(args)
    });
    const member = await client.user.get.query().catch(() => null);
    const role = member?.role ?? "member";
    const canProvision = role === "owner" || role === "admin";
    let wallet = await client.operatorWallet.get.query().catch(() => null);
    if (!wallet && canProvision) {
      const spinner5 = p11.spinner();
      spinner5.start("Provisioning operator wallet\u2026");
      try {
        const ready = await client.operatorWallet.ensureReady.mutate();
        wallet = ready.wallet;
        spinner5.stop("Operator wallet ready");
      } catch (error) {
        spinner5.stop("Could not provision operator wallet");
        p11.cancel(
          error instanceof Error ? error.message : "Open the dashboard to finish setup"
        );
        p11.log.info(`${webUrl}/operator`);
        process.exit(1);
      }
    } else if (!wallet && !canProvision) {
      p11.cancel(
        "Operator wallet is not set up. Ask your organization owner to fund or provision it in the dashboard."
      );
      p11.log.info(`${webUrl}/operator`);
      process.exit(1);
    }
    const balances = await client.operatorWallet.balances.query();
    const fundUrl = `${webUrl}/operator`;
    if (args.json) {
      console.log(
        JSON.stringify(
          {
            wallet,
            balances,
            fundUrl
          },
          null,
          2
        )
      );
      return;
    }
    p11.intro("Operator wallet");
    p11.log.info(`Address: ${wallet.operatorAddress}`);
    p11.log.info(`Chain ID: ${wallet.chainId}`);
    p11.log.info(`Status: ${wallet.status}`);
    const snapshots = balances?.snapshots ?? [];
    if (snapshots.length === 0) {
      p11.log.warn("No balance snapshots (refresh from dashboard if needed).");
    } else {
      p11.log.step("Balances");
      for (const snap of snapshots) {
        const bal = snap.status === "ok" && snap.balanceWei != null ? `${formatOkbWei(snap.balanceWei)} ${snap.nativeSymbol}` : "Unavailable";
        const low = snap.isLowBalance === true ? " (low)" : "";
        p11.log.message(`  ${snap.networkName}: ${bal}${low}`);
      }
    }
    p11.log.info(`Fund: ${fundUrl}`);
    p11.outro("");
  }
});

// src/commands/orgs.ts
import { defineCommand as defineCommand10, runCommand } from "citty";

// src/commands/orgs/list.ts
import * as p12 from "@clack/prompts";
import { defineCommand as defineCommand9 } from "citty";
function orgSlug(org) {
  return org.slug?.trim() || org.id;
}
var orgsListCommand = defineCommand9({
  meta: { description: "List organizations you belong to" },
  args: {
    json: {
      type: "boolean",
      description: "Output JSON",
      default: false
    }
  },
  async run({ args }) {
    if (!hasAuthCredentials()) {
      if (args.json) {
        console.log(JSON.stringify({ organizations: [], error: "not_signed_in" }));
        process.exit(1);
      }
      p12.intro("orgs list");
      p12.log.message("Not signed in.");
      p12.log.info(
        `Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`
      );
      p12.outro("");
      process.exit(1);
    }
    const session = loadCliSession();
    const apiUrl = resolveApiUrlFromEnvOrFile(session);
    const apiKey = process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
    if (!apiKey?.trim()) {
      if (args.json) {
        console.log(JSON.stringify({ organizations: [], error: "missing_api_key" }));
        process.exit(1);
      }
      p12.cancel("Missing TAPEHOST_API_KEY");
      process.exit(1);
    }
    const client = createTapehostClient({ apiUrl, apiKey });
    try {
      const [organizations, active] = await Promise.all([
        client.organization.all.query(),
        client.organization.active.query()
      ]);
      const rows = organizations.map((org) => {
        const membership = org.members?.[0];
        const slug = orgSlug(org);
        return {
          id: org.id,
          slug,
          name: org.name?.trim() || slug,
          role: membership?.role ?? "member",
          isDefault: Boolean(membership?.isDefault)
        };
      }).sort((a, b) => {
        if (a.isDefault !== b.isDefault) {
          return a.isDefault ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
      const activeSlug = active ? orgSlug(active) : null;
      if (args.json) {
        console.log(
          JSON.stringify(
            {
              organizations: rows,
              deployDefaultSlug: activeSlug
            },
            null,
            2
          )
        );
        return;
      }
      p12.intro("Organizations");
      if (rows.length === 0) {
        p12.log.message("No organizations. Create or join one in the dashboard.");
        p12.outro("");
        return;
      }
      const tableRows = rows.map((row2) => ({
        slug: row2.slug,
        name: row2.name.slice(0, 32),
        role: row2.role,
        default: row2.isDefault ? "\u2605" : ""
      }));
      console.table(tableRows);
      if (activeSlug) {
        p12.log.info(
          `Default for deploy (no --org): ${activeSlug}`
        );
      }
      p12.log.info("Override: tapehost deploy --org <slug>");
      p12.outro("");
    } catch (error) {
      if (args.json) {
        console.log(
          JSON.stringify({
            organizations: [],
            error: error instanceof Error ? error.message : "request_failed"
          })
        );
        process.exit(1);
      }
      p12.cancel(
        error instanceof Error ? error.message : "Failed to list organizations"
      );
      process.exit(1);
    }
  }
});

// src/commands/orgs.ts
var orgsCommand = defineCommand10({
  meta: { description: "Organization membership" },
  subCommands: {
    list: orgsListCommand
  },
  run(context) {
    return runCommand(orgsListCommand, { rawArgs: context.rawArgs });
  }
});

// src/commands/whoami.ts
import * as p13 from "@clack/prompts";
import { defineCommand as defineCommand11 } from "citty";
var whoamiCommand = defineCommand11({
  meta: { description: "Show authenticated account" },
  async run() {
    p13.intro("whoami");
    if (!hasAuthCredentials()) {
      p13.log.message("Not signed in.");
      p13.log.info(
        `Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`
      );
      p13.outro("");
      return;
    }
    const envOnly = Boolean(process.env.TAPEHOST_API_KEY?.trim()) && !loadCliSession();
    try {
      const session = loadCliSession();
      const apiUrl = resolveApiUrlFromEnvOrFile(session);
      const apiKey = process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
      if (!apiKey?.trim()) {
        throw new Error("Missing TAPEHOST_API_KEY");
      }
      const client = createTapehostClient({ apiUrl, apiKey });
      const profile = await client.user.get.query();
      if (!profile?.user) {
        p13.log.message("Not signed in.");
        p13.log.info("Run `tapehost login`.");
        p13.outro("");
        return;
      }
      const lines = [
        `User: ${profile.user.email || profile.user.id}`,
        profile.user.primaryWalletAddress ? `Wallet: ${profile.user.primaryWalletAddress}` : null,
        envOnly ? "Source: CI / environment (TAPEHOST_API_KEY)" : null,
        `API: ${apiUrl}`
      ].filter(Boolean);
      for (const line of lines) {
        p13.log.info(line);
      }
      p13.outro("");
    } catch (error) {
      p13.log.message("Not signed in.");
      p13.log.info(
        error instanceof Error ? error.message : "Credentials are invalid or expired. Run `tapehost login`."
      );
      p13.outro("");
    }
  }
});

// src/index.ts
var subCommandNames = [
  "init",
  "login",
  "logout",
  "whoami",
  "orgs",
  "operator",
  "link",
  "deploy",
  "deployments",
  "inspect"
];
var main = defineCommand12({
  meta: {
    name: "tapehost",
    description: "Tapehost CLI \u2014 deploy static apps to TapeOut DeWEB (tapehost)"
  },
  subCommands: {
    init: initCommand,
    login: loginCommand,
    logout: logoutCommand,
    whoami: whoamiCommand,
    orgs: orgsCommand,
    operator: operatorCommand,
    link: linkCommand,
    deploy: deployCommand,
    deployments: deploymentsCommand,
    inspect: inspectCommand
  },
  run(context) {
    const first = context.rawArgs.find((arg) => !arg.startsWith("-"));
    if (first && subCommandNames.includes(first)) {
      return;
    }
    return runCommand2(deployCommand, { rawArgs: context.rawArgs });
  }
});
runMain(main);
//# sourceMappingURL=index.js.map