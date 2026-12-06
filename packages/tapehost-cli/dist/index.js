#!/usr/bin/env node

// src/index.ts
import { defineCommand as defineCommand12, runCommand as runCommand2, runMain } from "citty";

// src/lib/cli-auth.ts
import * as p from "@clack/prompts";
var NotSignedInError = class extends Error {
  constructor() {
    super("Not signed in.");
    this.name = "NotSignedInError";
  }
};
function isNotSignedInError(error) {
  return error instanceof NotSignedInError;
}
function reportNotSignedIn() {
  p.log.message("Not signed in.");
  p.log.info("Run `tapehost login`.");
  p.outro("");
}
function handleNotSignedIn(error) {
  if (!isNotSignedInError(error)) {
    return false;
  }
  reportNotSignedIn();
  return true;
}

// src/lib/cli-help.ts
import { renderUsage } from "citty";
import { colors } from "consola/utils";
function colorizeHelpBackticks(text3) {
  return text3.replace(/`([^`]+)`/g, (_match, inner) => colors.cyan(inner));
}
async function printCliUsage(cmd, parent) {
  const text3 = colorizeHelpBackticks(await renderUsage(cmd, parent));
  process.stdout.write(`${text3}

`);
}

// src/lib/cli-request-error.ts
import * as p2 from "@clack/prompts";
import { TRPCClientError } from "@trpc/client";

// src/lib/config.ts
import fs from "fs";
import os from "os";
import path2 from "path";

// src/lib/defaults.ts
import path from "path";

// src/lib/production-origins.ts
var TAPEHOST_ORIGINS = {
  web: "https://tapehost.com",
  api: "https://api.tapehost.com",
  browser: "https://browser.tapehost.com",
  docs: "https://docs.tapehost.com"
};

// src/lib/defaults.ts
var DEV_API_URL = "http://localhost:4000";
var DEV_WEB_URL = "http://localhost:5173";
function bakedApiUrl() {
  if (true) {
    return "https://api.tapehost.com";
  }
  return TAPEHOST_ORIGINS.api;
}
function bakedWebUrl() {
  if (true) {
    return "https://tapehost.com";
  }
  return TAPEHOST_ORIGINS.web;
}
var WORKSPACE_CLI_ENTRY = /[/\\]packages[/\\]tapehost-cli[/\\]/;
function isWorkspaceCliEntry(entryPath = process.argv[1]) {
  if (!entryPath?.trim()) {
    return false;
  }
  return WORKSPACE_CLI_ENTRY.test(path.resolve(entryPath));
}
function isMonorepoDevCli() {
  const explicit = process.env.TAPEHOST_CLI_DEV?.trim();
  if (explicit === "1") {
    return true;
  }
  if (explicit === "0") {
    return false;
  }
  return isWorkspaceCliEntry();
}
function isLocalApiUrl(apiUrl) {
  return apiUrl.includes("127.0.0.1") || apiUrl.includes("localhost");
}
function defaultApiUrl() {
  if (isMonorepoDevCli()) {
    return DEV_API_URL;
  }
  return bakedApiUrl().replace(/\/$/, "");
}
function defaultWebUrl(apiUrl) {
  if (isLocalApiUrl(apiUrl)) {
    return DEV_WEB_URL;
  }
  return bakedWebUrl().replace(/\/$/, "");
}

// src/lib/deploy-network.ts
var CLI_DEPLOY_NETWORK_TESTNET = "operator-testnet-1952";
var CLI_DEPLOY_NETWORK_MAINNET = "operator-mainnet-196";
function normalizeCliDeployNetworkProfile(value) {
  const raw = value?.trim();
  if (!raw) {
    return void 0;
  }
  if (raw === "operator-mainnet-fork") {
    return CLI_DEPLOY_NETWORK_MAINNET;
  }
  if (raw === CLI_DEPLOY_NETWORK_MAINNET || raw === CLI_DEPLOY_NETWORK_TESTNET) {
    return raw;
  }
  return void 0;
}
function envRequestsMainnetDeploy() {
  const raw = process.env.TAPEHOST_DEPLOY_PROD?.trim();
  return raw === "1" || raw === "true" || raw === "yes";
}
function networkProfileFromDeployEnv() {
  const explicit = normalizeCliDeployNetworkProfile(
    process.env.TAPEHOST_DEPLOY_NETWORK?.trim()
  );
  if (process.env.TAPEHOST_DEPLOY_NETWORK?.trim() && !explicit) {
    throw new Error(
      `invalid TAPEHOST_DEPLOY_NETWORK: ${process.env.TAPEHOST_DEPLOY_NETWORK?.trim()} (use operator-testnet-1952 or operator-mainnet-196)`
    );
  }
  return explicit ?? null;
}
function resolveDeployNetworkProfile(input) {
  if (input?.prod === true || envRequestsMainnetDeploy()) {
    return CLI_DEPLOY_NETWORK_MAINNET;
  }
  const fromEnv = networkProfileFromDeployEnv();
  if (fromEnv) {
    return fromEnv;
  }
  if (input?.linkDefaultNetwork) {
    return input.linkDefaultNetwork;
  }
  return CLI_DEPLOY_NETWORK_TESTNET;
}
function deployNetworkUnavailableMessage(profile) {
  if (profile === CLI_DEPLOY_NETWORK_MAINNET) {
    return "Mainnet deploy (X Layer 196, live OKB) is not available on this host.";
  }
  return "Testnet deploy is not available on this host.";
}
function isMainnetDeployProfile(profile) {
  return profile === CLI_DEPLOY_NETWORK_MAINNET;
}

// src/lib/config.ts
var globalConfigDir = () => path2.join(os.homedir(), ".config", "tapehost");
var globalCredentialsPath = () => path2.join(globalConfigDir(), "credentials.json");
var projectLinkPath = (cwd = process.cwd()) => path2.join(cwd, ".tapehost", "project.json");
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
function normalizeProjectLinkDefaultNetwork(value) {
  return normalizeCliDeployNetworkProfile(value);
}
function loadProjectLink(cwd = process.cwd()) {
  const raw = readProjectLinkFile(cwd);
  if (!raw?.projectId?.trim()) {
    return null;
  }
  const orgSlug2 = raw.orgSlug?.trim();
  return {
    projectId: raw.projectId.trim(),
    defaultNetwork: normalizeProjectLinkDefaultNetwork(raw.defaultNetwork),
    ...orgSlug2 ? { orgSlug: orgSlug2 } : {}
  };
}
function saveProjectLink(link, cwd = process.cwd()) {
  const dir = path2.dirname(projectLinkPath(cwd));
  fs.mkdirSync(dir, { recursive: true });
  const defaultNetwork = normalizeProjectLinkDefaultNetwork(link.defaultNetwork);
  const payload = {
    ...link,
    ...defaultNetwork ? { defaultNetwork } : {}
  };
  if (!defaultNetwork) {
    delete payload.defaultNetwork;
  }
  fs.writeFileSync(projectLinkPath(cwd), `${JSON.stringify(payload, null, 2)}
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
  const fromEnv = process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "");
  if (fromEnv) {
    return fromEnv;
  }
  if (isMonorepoDevCli()) {
    return defaultApiUrl();
  }
  const fromSession = fallback?.apiUrl?.trim()?.replace(/\/$/, "");
  if (fromSession) {
    return fromSession;
  }
  return defaultApiUrl();
}
function resolveApiUrl() {
  return resolveApiUrlFromEnvOrFile(loadCliSession());
}
function resolveLoginApiUrl() {
  return resolveApiUrlFromEnvOrFile(loadCliSession());
}
function resolveLoginWebUrl(apiUrl) {
  const session = loadCliSession();
  return resolveWebUrlFromEnvOrFile(
    session ? { ...session, apiUrl } : void 0
  );
}
function resolveWebUrlFromEnvOrFile(fallback) {
  const fromEnv = process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "");
  if (fromEnv) {
    return fromEnv;
  }
  if (isMonorepoDevCli()) {
    return defaultWebUrl(defaultApiUrl());
  }
  const fromSession = fallback?.webUrl?.trim()?.replace(/\/$/, "");
  if (fromSession) {
    return fromSession;
  }
  return defaultWebUrl(resolveApiUrlFromEnvOrFile(fallback));
}
function resolveWebUrl() {
  return resolveWebUrlFromEnvOrFile(loadCliSession());
}
function browserLocalUrl(url) {
  return url.replace(/:\/\/127\.0\.0\.1(?=[:/]|$)/g, "://localhost");
}

// src/lib/cli-request-error.ts
function errorCauseChain(error) {
  const chain = [];
  let current = error;
  while (current instanceof Error) {
    chain.push(current);
    current = current.cause;
  }
  return chain;
}
function isUnreachableApiError(error) {
  if (error instanceof TRPCClientError) {
    const chain2 = errorCauseChain(error);
    const text4 = chain2.map((e) => e.message).join("\n");
    if (/fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
      text4
    )) {
      return true;
    }
  }
  const chain = errorCauseChain(error);
  if (chain.length === 0) {
    const text4 = String(error);
    return /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
      text4
    );
  }
  const text3 = chain.map((e) => `${e.message}
${e.stack ?? ""}`).join("\n");
  return /fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
    text3
  );
}
function reportUnreachableApi(apiUrl = resolveApiUrl()) {
  p2.log.message("Could not reach the Tapehost API.");
  p2.log.info(`API: ${apiUrl}`);
  if (isLocalApiUrl(apiUrl)) {
    if (isMonorepoDevCli()) {
      p2.log.info(
        "Start the local API (tapehost-api on port 4000), then try again."
      );
    } else {
      p2.log.info(
        "Your session points at a local API. Run `tapehost login` to use testnet, or start the local API."
      );
    }
  } else {
    p2.log.info("Check your connection and try again.");
  }
  p2.outro("");
}
function isGenericUnauthorized(error) {
  if (!(error instanceof TRPCClientError)) {
    return false;
  }
  const code = error.data?.code;
  if (code === "UNAUTHORIZED") {
    const message = error.message?.trim() ?? "";
    return !message || message === "UNAUTHORIZED";
  }
  return false;
}
function handleUnauthorizedError(error, cwd = process.cwd()) {
  if (!isGenericUnauthorized(error)) {
    return false;
  }
  const linkedOrg = loadProjectLink(cwd)?.orgSlug?.trim();
  p2.log.message("API request was not authorized.");
  if (linkedOrg) {
    p2.log.info(
      `A stale org in .tapehost/project.json (\u201C${linkedOrg}\u201D) may be overriding the API default. Remove or fix it, pass \`--org <slug>\` from \`tapehost orgs list\`, or run account commands like \`tapehost operator\` from a directory without .tapehost/.`
    );
  } else if (process.env.TAPEHOST_ORG?.trim()) {
    p2.log.info(
      `TAPEHOST_ORG is set to \u201C${process.env.TAPEHOST_ORG.trim()}\u201D. Unset it or use a slug from \`tapehost orgs list\`.`
    );
  } else {
    p2.log.info("Run `tapehost login` to refresh credentials.");
  }
  p2.outro("");
  return true;
}
function handleRequestError(error, apiUrl) {
  if (!isUnreachableApiError(error)) {
    return false;
  }
  reportUnreachableApi(apiUrl ?? resolveApiUrl());
  return true;
}
function projectAccessMessage(error) {
  if (error instanceof TRPCClientError) {
    return error.message.includes("You do not have access to this project");
  }
  return error instanceof Error && error.message.includes("You do not have access to this project");
}
function handleProjectAccessError(error) {
  if (!projectAccessMessage(error)) {
    return false;
  }
  const link = loadProjectLink();
  p2.log.message("This project is not in the active organization.");
  if (link?.orgSlug) {
    p2.log.info(
      `Try \`tapehost link --org ${link.orgSlug}\` to refresh the link file, or pass \`--org ${link.orgSlug}\`.`
    );
  } else {
    p2.log.info(
      "Run `tapehost orgs list`, then `tapehost link --org <slug>` and try again."
    );
  }
  p2.outro("");
  return true;
}

// src/commands/deploy.ts
import * as p7 from "@clack/prompts";
import { defineCommand } from "citty";

// src/lib/deploy-gas-preflight.ts
import * as p4 from "@clack/prompts";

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

// src/lib/print-gas-preflight.ts
import * as p3 from "@clack/prompts";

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
var FIRST_DEPLOY_PROVISION_NOTE = "This estimate includes one-time on-chain provisioning. Subsequent deployments are normally a smaller charge.";
function estimateIncludesOneTimeProvision(estimate) {
  if (estimate.status !== "ok") {
    return false;
  }
  const provisionWei = estimate.nativeProvisionFeeWei;
  return Boolean(
    provisionWei && BigInt(provisionWei) > 0n && estimate.nativeFeeBreakdown
  );
}
function row(label, value) {
  p3.log.message(`  ${label.padEnd(36)} ${value}`);
}
function printDeploymentGasPreflight(preflight) {
  const estimate = preflight.estimate;
  const balance = preflight.balance;
  const symbol = estimate.nativeSymbol ?? "OKB";
  const belowMinimum = preflight.warnBelowMinimum === true;
  const belowRecommended = preflight.warnRecommended === true;
  const fundedEnough = !belowMinimum && !belowRecommended;
  p3.log.step("Confirm deployment cost");
  if (estimate.status === "unavailable") {
    p3.log.warn("Gas cost estimate is unavailable. Try again before deploying.");
    return;
  }
  if (fundedEnough) {
    p3.log.message(
      "Review the estimated cost and your operator balance, then confirm to deploy."
    );
  } else if (belowMinimum) {
    p3.log.warn(
      "Balance is below the estimated minimum \u2014 publishing may fail after some steps succeed."
    );
  } else {
    p3.log.warn(
      "Balance is below recommended \u2014 the wallet could run dry before all steps finish."
    );
  }
  const breakdown = estimate.nativeFeeBreakdown;
  const provisionWei = estimate.nativeProvisionFeeWei;
  row(
    "Network",
    `${estimate.networkName ?? "\u2014"}${estimate.chainId != null ? ` (${estimate.chainId})` : ""}`
  );
  row(
    "Current operator balance",
    balance?.status === "ok" && balance.balanceWei != null ? weiLabel(balance.balanceWei, symbol) : "Unavailable"
  );
  if (belowMinimum || belowRecommended) {
    row(
      "Recommended balance",
      weiLabel(estimate.recommendedBalanceWei, symbol)
    );
  }
  if (provisionWei && BigInt(provisionWei) > 0n && breakdown) {
    row("Transistor mint", weiLabel(breakdown.transistorMintWei, symbol));
    row("Tapeout fee", weiLabel(breakdown.tapeoutFeeWei, symbol));
    row("Container open fee", weiLabel(breakdown.openFeeWei, symbol));
  }
  row("Estimated gas cost", weiLabel(estimate.estimatedGasCostWei, symbol));
  if (estimate.protocolFeeWei && BigInt(estimate.protocolFeeWei) > 0n) {
    row(
      "DomainBinding protocol fee",
      weiLabel(estimate.protocolFeeWei, symbol)
    );
  }
  row(
    "Estimated minimum total",
    weiLabel(estimate.estimatedMinCostWei, symbol)
  );
  if (!fundedEnough) {
    const shortfall = belowMinimum ? preflight.shortfallMinWei : preflight.shortfallWei;
    if (shortfall != null) {
      row("Estimated shortfall", weiLabel(shortfall, symbol));
    }
  }
  if (estimate.transactionCount != null) {
    row("Expected transactions", String(estimate.transactionCount));
  }
}
function lowBalanceConfirmMessage(operatorFundUrl) {
  return `Top up: ${operatorFundUrl}
Or run \`tapehost operator\` for address and balances.

Proceed anyway?`;
}
function fundedDeployConfirmMessage() {
  return "Continue deploy?";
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
    p4.cancel(
      error instanceof Error ? error.message : "Gas preflight failed"
    );
    process.exit(1);
  }
  printDeploymentGasPreflight(preflight);
  if (isMainnetDeployProfile(input.networkProfile)) {
    p4.log.warn(
      "Mainnet deploy uses live OKB on X Layer (chain 196). Confirm the operator wallet is funded on mainnet."
    );
  }
  if (preflight.estimate.status === "unavailable") {
    p4.cancel("Gas estimate unavailable. Try again later.");
    process.exit(1);
  }
  const needsLowBalanceAck = preflight.warnBelowMinimum === true || preflight.warnRecommended === true;
  const confirmMessage = needsLowBalanceAck ? lowBalanceConfirmMessage(operatorFundUrl) : fundedDeployConfirmMessage();
  if (estimateIncludesOneTimeProvision(preflight.estimate)) {
    p4.log.message(FIRST_DEPLOY_PROVISION_NOTE);
  }
  const ok = await p4.confirm({ message: confirmMessage });
  if (p4.isCancel(ok) || !ok) {
    p4.cancel("Cancelled");
    process.exit(0);
  }
  const acknowledgedLowBalance = needsLowBalanceAck;
  if (acknowledgedLowBalance) {
    preflight = await client.deploymentGas.preflight.mutate({
      projectId: input.projectId,
      networkProfile: input.networkProfile,
      proceedDespiteLowBalance: true
    });
    if (preflight.estimate.status === "unavailable") {
      p4.cancel("Gas estimate unavailable. Try again later.");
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

// src/lib/deployment-links.ts
import * as p5 from "@clack/prompts";

// src/lib/dashboard-url.ts
function projectDeploymentsUrl(projectId, webUrl) {
  const base = (webUrl || resolveWebUrl()).replace(/\/$/, "");
  return `${base}/project/${projectId}?tab=deployments`;
}

// src/lib/tape-access-url.ts
function resolveTapeLinkBase() {
  const base = process.env.TAPEHOST_TAPE_LINK_BASE?.trim() || process.env.TAPEHOST_TAPE_LINK_BASE_URL?.trim() || process.env.TAPEHOST_WEB_URL?.trim() || loadGlobalCredentials()?.webUrl || resolveWebUrl();
  return base.replace(/\/$/, "");
}
function absoluteTapeHref(href, webUrl) {
  if (!href?.trim()) {
    return null;
  }
  const path5 = href.trim();
  if (/^https?:\/\//i.test(path5)) {
    return path5;
  }
  const base = webUrl?.replace(/\/$/, "") || resolveTapeLinkBase();
  if (path5.startsWith("/")) {
    return `${base}${path5}`;
  }
  return `${base}/${path5}`;
}

// src/lib/deployment-links.ts
async function resolveDeploymentSiteUrl(client, deploymentId, webUrl) {
  try {
    const access = await client.deployment.tapeAccess.query({ deploymentId });
    if (!access) {
      return null;
    }
    const tapeLink = absoluteTapeHref(access.tapeUrl, webUrl);
    if (tapeLink) {
      return tapeLink;
    }
    return absoluteTapeHref(access.containerViewerUrl, webUrl);
  } catch {
    return null;
  }
}
function printDeploymentDashboard(projectId, webUrl) {
  p5.log.success(`Dashboard: ${projectDeploymentsUrl(projectId, webUrl)}`);
}
async function printDeploymentTapeLinks(client, deploymentId, webUrl) {
  const site = await resolveDeploymentSiteUrl(client, deploymentId, webUrl);
  if (!site) {
    return false;
  }
  p5.log.success(site);
  return true;
}

// src/lib/find-new-deployment.ts
import { TRPCClientError as TRPCClientError2 } from "@trpc/client";
var terminal = /* @__PURE__ */ new Set(["done", "error", "cancelled"]);
var isTransientAuthError = (error) => {
  if (!(error instanceof TRPCClientError2)) {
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
import path3 from "path";
function isStaleProjectLinkError(error) {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return msg.includes("do not have access to this project") || msg.includes("project not found") || msg.includes("not authorized");
}
async function ensureProjectLink(client, options) {
  const cwd = options?.cwd ?? process.cwd();
  const orgSlug2 = options?.orgSlug?.trim();
  let existing = loadProjectLink(cwd);
  if (existing) {
    if (orgSlug2 && existing.orgSlug !== orgSlug2) {
      existing = { ...existing, orgSlug: orgSlug2 };
      saveProjectLink(existing, cwd);
    }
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
  const folderName = path3.basename(cwd);
  const name = folderName || "app";
  const created = await client.project.ensureCliProject.mutate({
    name,
    buildPath: "/"
  });
  const link = {
    projectId: created.projectId,
    defaultNetwork: CLI_DEPLOY_NETWORK_TESTNET,
    ...orgSlug2 ? { orgSlug: orgSlug2 } : {}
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
    throw new NotSignedInError();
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
  const apiUrl = (options?.apiUrl || resolveApiUrl()).replace(/\/$/, "");
  const apiKey = options?.apiKey || resolveCredentialsFromEnv()?.apiKey || loadCliSession()?.apiKey;
  if (!apiKey?.trim()) {
    throw new NotSignedInError();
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
    description: "Organization slug override. Project commands default to .tapehost/project.json then starred org; account commands (e.g. operator) ignore the link file unless this is set",
    required: false
  }
};
function resolveOrgSlugFromArgs(args, cwd = process.cwd(), options = {}) {
  const fromArg = typeof args.org === "string" ? args.org.trim() : "";
  if (fromArg) {
    return fromArg;
  }
  const fromEnv = process.env.TAPEHOST_ORG?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (options.useProjectLink === false) {
    return void 0;
  }
  const fromLink = loadProjectLink(cwd)?.orgSlug?.trim();
  return fromLink || void 0;
}
function resolveOrgSlugForProjectCommands(args, cwd = process.cwd()) {
  return resolveOrgSlugFromArgs(args, cwd);
}
function resolveOrgSlugForAccountCommands(args, cwd = process.cwd()) {
  return resolveOrgSlugFromArgs(args, cwd, { useProjectLink: false });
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
    throw new NotSignedInError();
  }
  return {
    ...session,
    apiUrl: resolveApiUrlFromEnvOrFile(session),
    webUrl: resolveWebUrlFromEnvOrFile(session)
  };
}
async function resolveTapehostContext(input) {
  const session = resolveSession();
  const requestedSlug = input.orgSlug?.trim();
  const baseClient = createTapehostClient({
    apiUrl: session.apiUrl,
    apiKey: session.apiKey
  });
  let orgSlug2;
  let organizationId;
  if (requestedSlug) {
    const organizations = await baseClient.organization.all.query();
    const match = organizations.find((org) => slugMatches(requestedSlug, org));
    if (!match) {
      throw new Error(
        `You are not a member of organization "${requestedSlug}", or it does not exist. Run \`tapehost orgs list\`, then retry with \`--org <slug>\`.`
      );
    }
    orgSlug2 = orgSlugKey(match);
    organizationId = match.id;
  } else {
    ({ orgSlug: orgSlug2, organizationId } = await resolveActiveOrg(baseClient, void 0));
  }
  const client = createTapehostClient({
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
    orgSlug: orgSlug2
  });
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
import path4 from "path";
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
  const file = path4.join(cwd, ".tapehostignore");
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
  const tmpZip = path4.join(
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

// src/lib/with-spinner.ts
import * as p6 from "@clack/prompts";
function shouldShowSpinner(options) {
  if (options?.enabled === false) {
    return false;
  }
  return Boolean(process.stderr.isTTY);
}
async function withSpinner(label, fn, options) {
  if (!shouldShowSpinner(options)) {
    return fn();
  }
  const spinner6 = p6.spinner();
  spinner6.start(label);
  try {
    return await fn();
  } finally {
    spinner6.stop(label);
  }
}

// src/lib/cli-labels.ts
import { formatDistanceToNow, parseISO } from "date-fns";
var NETWORK_PROFILE_LABELS = {
  "operator-testnet-1952": "X Layer testnet",
  "operator-mainnet-196": "X Layer mainnet"
};
var DEPLOYMENT_STATUS_LABELS = {
  done: "Complete",
  error: "Failed",
  cancelled: "Cancelled",
  pending: "Pending",
  queued: "Queued",
  building: "Building",
  publishing: "Publishing"
};
function networkProfileLabel(profile) {
  if (!profile?.trim()) {
    return "\u2014";
  }
  return NETWORK_PROFILE_LABELS[profile] ?? profile;
}
function deploymentStatusLabel(status) {
  if (!status?.trim()) {
    return "\u2014";
  }
  const key = status.trim().toLowerCase();
  return DEPLOYMENT_STATUS_LABELS[key] ?? status;
}
function shortDeploymentId(id) {
  const t = id.trim();
  if (t.length <= 12) {
    return t;
  }
  return `${t.slice(0, 8)}\u2026`;
}
function userFullName(input) {
  const name = [input.firstName, input.lastName].map((part) => part?.trim()).filter(Boolean).join(" ");
  return name || null;
}
function shortAddress(address) {
  if (!address?.trim()) {
    return null;
  }
  const a = address.trim();
  if (a.length <= 14) {
    return a;
  }
  return `${a.slice(0, 6)}\u2026${a.slice(-4)}`;
}
function formatDeploymentWhen(createdAt, now = /* @__PURE__ */ new Date()) {
  if (!createdAt?.trim()) {
    return "\u2014";
  }
  try {
    return formatDistanceToNow(parseISO(createdAt.trim()), {
      addSuffix: true
    });
  } catch {
    return createdAt.slice(0, 19);
  }
}

// src/commands/deploy.ts
var deployCommand = defineCommand({
  meta: {
    name: "deploy",
    description: "Deploy this directory (CLI upload or linked GitHub project)"
  },
  args: {
    ...ORG_ARGS,
    logs: {
      type: "boolean",
      description: "Stream build logs in the terminal",
      default: false
    },
    prod: {
      type: "boolean",
      description: "Publish on X Layer mainnet (chain 196, live OKB). Default: testnet (1952).",
      default: false
    }
  },
  async run({ args }) {
    const useProd = Boolean(args.prod);
    p7.intro(
      useProd ? `Deploy \u2014 ${networkProfileLabel("operator-mainnet-196")}` : "Deploy"
    );
    let client;
    let webUrl;
    let orgSlug2;
    let apiUrl;
    let apiKey;
    let link;
    let project;
    let previousTopId;
    let before;
    let networkProfile;
    try {
      ({
        client,
        webUrl,
        orgSlug: orgSlug2,
        apiUrl,
        apiKey,
        link,
        project,
        previousTopId,
        before,
        networkProfile
      } = await (async () => {
        const ctx = await resolveTapehostContext({
          orgSlug: resolveOrgSlugForProjectCommands(args)
        });
        const resolvedLink = await ensureProjectLink(ctx.client, {
          orgSlug: ctx.orgSlug
        });
        await assertLinkedProjectInOrg(
          ctx.client,
          resolvedLink.projectId,
          ctx.orgSlug
        );
        const resolvedNetworkProfile = resolveDeployNetworkProfile({
          prod: useProd,
          linkDefaultNetwork: resolvedLink.defaultNetwork
        });
        const resolvedProject = await ctx.client.project.one.query({
          projectId: resolvedLink.projectId
        });
        const networks = await ctx.client.deployment.listDeploymentNetworks.query();
        if (!networks.some(
          (n) => n.networkProfile === resolvedNetworkProfile
        )) {
          throw new Error(
            deployNetworkUnavailableMessage(resolvedNetworkProfile)
          );
        }
        const deploymentHistory = await ctx.client.deployment.allByProject.query({
          projectId: resolvedLink.projectId
        });
        return {
          ...ctx,
          link: resolvedLink,
          project: resolvedProject,
          previousTopId: deploymentHistory[0]?.deploymentId ?? null,
          before: deploymentHistory,
          networkProfile: resolvedNetworkProfile
        };
      })());
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleProjectAccessError(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      p7.cancel(error instanceof Error ? error.message : "Prepare failed");
      process.exit(1);
    }
    if (isMainnetDeployProfile(networkProfile)) {
      p7.log.message(
        `Network: ${networkProfileLabel(networkProfile)} (live OKB)`
      );
    }
    const useCliSource = project.sourceType === "cli";
    const { gasPreflightAck } = await runDeployGasPreflight(client, {
      projectId: link.projectId,
      networkProfile,
      webUrl
    });
    const useRedeploy = !useCliSource && before.some((d) => d.status === "done");
    let deploymentId;
    if (useCliSource) {
      deploymentId = await withSpinner("Uploading and queueing\u2026", async () => {
        const reserved = await client.project.reserveCliDeploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck
        });
        const id = reserved.deploymentId;
        const zipPath = await zipProjectDirectory();
        try {
          await uploadCliSource(id, zipPath, {
            apiUrl,
            apiKey,
            orgSlug: resolveOrgSlugForProjectCommands(args)
          });
          await client.project.commitCliDeploy.mutate({
            projectId: link.projectId,
            deploymentId: id,
            gasPreflightAck,
            networkProfile
          });
        } finally {
          fs4.unlink(zipPath, () => void 0);
        }
        return id;
      });
    } else {
      deploymentId = await withSpinner("Starting deployment\u2026", async () => {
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
        return findNewestDeploymentAfter(
          client,
          link.projectId,
          previousTopId
        );
      });
    }
    p7.log.success("Deployment queued");
    printDeploymentDashboard(link.projectId, webUrl);
    await printDeploymentTapeLinks(client, deploymentId, webUrl);
    if (!args.logs) {
      p7.log.message("Tip: `tapehost deploy --logs` streams build output.");
    }
    if (args.logs) {
      p7.log.step("Build logs");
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
        p7.log.success("Deployment complete");
      } else {
        p7.log.warn(deploymentStatusLabel(result2.status));
      }
      finishDeploy(
        client,
        link.projectId,
        deploymentId,
        result2.status,
        webUrl
      );
      if (result2.status === "error") {
        p7.cancel(result2.errorMessage || "Deployment failed");
        process.exit(1);
      }
      return;
    }
    const waitSpinner = p7.spinner();
    waitSpinner.start("Waiting for completion\u2026");
    const result = await waitForDeploymentById(
      client,
      deploymentId,
      link.projectId,
      {}
    );
    waitSpinner.stop(
      result.status === "done" ? "Deployment complete" : deploymentStatusLabel(result.status)
    );
    await finishDeploy(
      client,
      link.projectId,
      deploymentId,
      result.status,
      webUrl
    );
    if (result.status === "error") {
      p7.cancel(result.errorMessage || "Deployment failed");
      process.exit(1);
    }
  }
});
async function finishDeploy(client, _projectId, deploymentId, status, webUrl) {
  const hasTape = await printDeploymentTapeLinks(
    client,
    deploymentId,
    webUrl
  );
  const outro13 = status === "done" && hasTape ? "Live on Tape" : deploymentStatusLabel(status);
  p7.outro(outro13);
}

// src/commands/deployments.ts
import * as p9 from "@clack/prompts";
import { defineCommand as defineCommand2 } from "citty";

// src/lib/require-project-link.ts
import * as p8 from "@clack/prompts";
function requireProjectLink() {
  const link = loadProjectLink();
  if (link) {
    return link;
  }
  p8.cancel("This directory is not linked to Tapehost.");
  p8.log.info("Run `tapehost link` to pick a project, or `tapehost init` to create one.");
  process.exit(1);
}

// src/commands/deployments.ts
var LIST_LIMIT = 20;
function deploymentsListTitle(count) {
  return `${count} Deployment${count === 1 ? "" : "s"}`;
}
function printDeploymentBlock(row2) {
  p9.log.message(`Title: ${row2.title}`);
  p9.log.message(`Status: ${row2.status}`);
  p9.log.message(`When: ${row2.when}`);
  p9.log.message(`Id: ${row2.id}`);
  if (row2.network) {
    p9.log.message(`Network: ${row2.network}`);
  }
  if (row2.site) {
    p9.log.message(`Site: ${row2.site}`);
  }
}
async function siteUrlsForDone(client, webUrl, rows) {
  const done = rows.filter((d) => d.status === "done");
  const entries = await Promise.all(
    done.map(async (d) => {
      const site = await resolveDeploymentSiteUrl(
        client,
        d.deploymentId,
        webUrl
      );
      return [d.deploymentId, site];
    })
  );
  const map = /* @__PURE__ */ new Map();
  for (const [id, site] of entries) {
    if (site) {
      map.set(id, site);
    }
  }
  return map;
}
var deploymentsCommand = defineCommand2({
  meta: {
    name: "deployments",
    description: "List deployments for the linked application"
  },
  args: {
    ...ORG_ARGS
  },
  async run({ args }) {
    let list;
    try {
      const loaded = await withSpinner("Loading deployments\u2026", async () => {
        const ctx = await resolveTapehostContext({
          orgSlug: resolveOrgSlugForProjectCommands(args)
        });
        const link = requireProjectLink();
        await assertLinkedProjectInOrg(
          ctx.client,
          link.projectId,
          ctx.orgSlug
        );
        const rows = await ctx.client.deployment.allByProject.query({
          projectId: link.projectId
        });
        const slice2 = rows.slice(0, LIST_LIMIT);
        const sites2 = await siteUrlsForDone(
          ctx.client,
          ctx.webUrl,
          slice2
        );
        return { rows, slice: slice2, sites: sites2 };
      });
      list = loaded.rows;
      const { slice, sites } = loaded;
      if (list.length === 0) {
        p9.intro("Deployments");
        p9.log.message("No deployments yet.");
        p9.outro("");
        return;
      }
      p9.intro(deploymentsListTitle(list.length));
      for (let i = 0; i < slice.length; i++) {
        const d = slice[i];
        if (i > 0) {
          p9.log.message("---");
        }
        const title = d.title?.trim() || shortDeploymentId(d.deploymentId);
        printDeploymentBlock({
          title,
          status: deploymentStatusLabel(d.status),
          when: formatDeploymentWhen(d.createdAt),
          id: d.deploymentId,
          network: d.networkProfile ? networkProfileLabel(d.networkProfile) : null,
          site: sites.get(d.deploymentId) ?? null
        });
      }
      if (list.length > LIST_LIMIT) {
        p9.log.message(
          `Showing ${LIST_LIMIT} of ${list.length} deployments.`
        );
      }
      p9.outro("");
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleProjectAccessError(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      throw error;
    }
  }
});

// src/commands/init.ts
import * as p10 from "@clack/prompts";
import open from "open";
import { defineCommand as defineCommand3 } from "citty";
var initCommand = defineCommand3({
  meta: {
    name: "init",
    description: "Create a serverless DeWEB project and link this directory"
  },
  args: {
    ...ORG_ARGS
  },
  async run({ args }) {
    let client;
    let webUrl;
    let orgSlug2;
    try {
      ({ client, webUrl, orgSlug: orgSlug2 } = await resolveTapehostContext({
        orgSlug: resolveOrgSlugForProjectCommands(args)
      }));
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      throw error;
    }
    const providers = await client.github.githubProviders.query();
    if (providers.length === 0) {
      p10.log.warn("No GitHub account connected.");
      const connect = await client.github.connectPlatformGithub.mutate({
        additionalInstallation: true
      });
      if (connect.installUrl) {
        p10.log.info(`Open to connect GitHub:
${connect.installUrl}`);
        await open(connect.installUrl).catch(() => void 0);
      }
      p10.cancel("Connect GitHub in the dashboard, then run `tapehost init` again.");
      process.exit(1);
    }
    const githubId = await p10.select({
      message: "GitHub account",
      options: providers.map((g) => ({
        value: g.githubId,
        label: g.gitProvider?.name || g.githubId
      }))
    });
    if (p10.isCancel(githubId)) {
      p10.cancel("Cancelled");
      process.exit(0);
    }
    const repos = await client.github.getGithubRepositories.query({
      githubId: String(githubId)
    });
    if (repos.length === 0) {
      p10.cancel("No repositories found for this installation.");
      process.exit(1);
    }
    const repo = await p10.select({
      message: "Repository",
      options: repos.map((r) => ({
        value: r.full_name,
        label: r.full_name
      }))
    });
    if (p10.isCancel(repo)) {
      p10.cancel("Cancelled");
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
    const branch = await p10.select({
      message: "Branch",
      options: branchNames.map((b) => ({
        value: b,
        label: b
      }))
    });
    if (p10.isCancel(branch)) {
      p10.cancel("Cancelled");
      process.exit(0);
    }
    const projectName = await p10.text({
      message: "Project name",
      placeholder: name,
      defaultValue: name,
      validate: (v) => v?.trim() ? void 0 : "Required"
    });
    if (p10.isCancel(projectName)) {
      p10.cancel("Cancelled");
      process.exit(0);
    }
    const buildPath = await p10.text({
      message: "Root directory",
      placeholder: "/",
      defaultValue: "/"
    });
    if (p10.isCancel(buildPath)) {
      p10.cancel("Cancelled");
      process.exit(0);
    }
    const spinner6 = p10.spinner();
    spinner6.start("Creating project\u2026");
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
      defaultNetwork: CLI_DEPLOY_NETWORK_TESTNET,
      orgSlug: orgSlug2
    });
    spinner6.stop("Project created");
    p10.log.success(`Dashboard: ${webUrl}/project/${projectId}?tab=deployments`);
    p10.outro(
      `Linked ${String(projectName).trim()}. Run \`tapehost deploy\` to publish from GitHub.`
    );
  }
});

// src/commands/inspect.ts
import * as p11 from "@clack/prompts";
import { defineCommand as defineCommand4 } from "citty";
var inspectCommand = defineCommand4({
  meta: { name: "inspect", description: "Inspect a deployment" },
  args: {
    ...ORG_ARGS,
    deploymentId: {
      type: "positional",
      description: "Deployment ID",
      required: true
    }
  },
  async run({ args }) {
    const deploymentId = String(args.deploymentId);
    const loaded = await (async () => {
      try {
        return await withSpinner("Loading deployment\u2026", async () => {
          const { client: c, orgSlug: orgSlug2, webUrl: w } = await resolveTapehostContext({
            orgSlug: resolveOrgSlugForProjectCommands(args)
          });
          const link = requireProjectLink();
          await assertLinkedProjectInOrg(c, link.projectId, orgSlug2);
          const list = await c.deployment.allByProject.query({
            projectId: link.projectId
          });
          const found = list.find(
            (d) => d.deploymentId === deploymentId || d.deploymentId.startsWith(deploymentId)
          );
          if (!found) {
            return { row: null, client: c, webUrl: w };
          }
          return { row: found, client: c, webUrl: w };
        });
      } catch (error) {
        if (handleNotSignedIn(error)) {
          return { handled: true };
        }
        if (handleProjectAccessError(error)) {
          return { handled: true };
        }
        if (handleUnauthorizedError(error)) {
          return { handled: true };
        }
        throw error;
      }
    })();
    if ("handled" in loaded) {
      return;
    }
    const { row: row2, client, webUrl } = loaded;
    if (!row2) {
      p11.cancel("Deployment not found for linked application.");
      process.exit(1);
    }
    const introTitle = row2.title?.trim() || shortDeploymentId(row2.deploymentId);
    p11.intro(introTitle);
    p11.log.info(`Status: ${deploymentStatusLabel(row2.status)}`);
    if (row2.createdAt) {
      p11.log.info(`Created: ${formatDeploymentWhen(row2.createdAt)}`);
    }
    if (row2.networkProfile) {
      p11.log.info(`Network: ${networkProfileLabel(row2.networkProfile)}`);
    }
    if (row2.status === "done") {
      const access = await withSpinner(
        "Fetching tape URL\u2026",
        () => client.deployment.tapeAccess.query({
          deploymentId: row2.deploymentId
        })
      );
      const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
      const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
      if (tapeLink) {
        p11.log.success(tapeLink);
      } else if (viewerLink) {
        p11.log.success(viewerLink);
      }
    }
    if (row2.errorMessage) {
      p11.log.warn(row2.errorMessage);
    }
    p11.outro(row2.status === "done" ? "Live on Tape" : "");
  }
});

// src/commands/link.ts
import * as p12 from "@clack/prompts";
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
function linkOutro(name) {
  p12.outro(`Linked ${name}`);
}
var MANUAL_ID = "__manual_project_id__";
async function linkProject(client, projectId, existing, orgSlug2) {
  const trimmed = projectId.trim();
  const project = await withSpinner(
    "Linking project\u2026",
    () => client.project.one.query({ projectId: trimmed })
  );
  const link = {
    projectId: trimmed,
    defaultNetwork: existing?.defaultNetwork ?? CLI_DEPLOY_NETWORK_TESTNET,
    orgSlug: orgSlug2
  };
  saveProjectLink(link);
  linkOutro(project.name);
}
var linkCommand = defineCommand5({
  meta: { name: "link", description: "Link directory to a Tapehost project" },
  args: {
    ...ORG_ARGS,
    projectId: {
      type: "positional",
      description: "Project ID (skips interactive picker)",
      required: false
    }
  },
  async run({ args }) {
    const existing = loadProjectLink();
    p12.intro("Link project");
    const positionalId = typeof args.projectId === "string" ? args.projectId.trim() : "";
    let client;
    let orgSlug2;
    try {
      if (positionalId) {
        ({ client, orgSlug: orgSlug2 } = await withSpinner(
          "Connecting\u2026",
          () => resolveTapehostContext({
            orgSlug: resolveOrgSlugForProjectCommands(args)
          })
        ));
        await linkProject(client, positionalId, existing, orgSlug2);
        return;
      }
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleProjectAccessError(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      throw error;
    }
    let projects;
    try {
      ({ client, projects, orgSlug: orgSlug2 } = await withSpinner(
        "Loading projects\u2026",
        async () => {
          const ctx = await resolveTapehostContext({
            orgSlug: resolveOrgSlugForProjectCommands(args)
          });
          const rows = await listLinkableProjects(ctx.client);
          return {
            client: ctx.client,
            projects: rows,
            orgSlug: ctx.orgSlug
          };
        }
      ));
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleProjectAccessError(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      throw error;
    }
    if (projects.length === 0) {
      p12.log.warn("No projects in this organization.");
      p12.log.info(
        "Create one with `tapehost init` or in the dashboard, then run `tapehost link` again."
      );
      p12.cancel("Nothing to link");
      process.exit(1);
    }
    const picked = await p12.select({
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
    if (p12.isCancel(picked)) {
      p12.cancel("Cancelled");
      process.exit(0);
    }
    if (picked === MANUAL_ID) {
      const projectId = await p12.text({
        message: "Project ID",
        placeholder: existing?.projectId,
        initialValue: existing?.projectId,
        validate: (v) => v?.trim() ? void 0 : "Required"
      });
      if (p12.isCancel(projectId)) {
        p12.cancel("Cancelled");
        process.exit(0);
      }
      await linkProject(client, String(projectId), existing, orgSlug2);
      return;
    }
    const match = projects.find((row2) => row2.projectId === picked);
    if (match) {
      const link = {
        projectId: match.projectId,
        defaultNetwork: existing?.defaultNetwork ?? CLI_DEPLOY_NETWORK_TESTNET,
        orgSlug: orgSlug2
      };
      saveProjectLink(link);
      linkOutro(match.projectName);
      return;
    }
    await linkProject(client, String(picked), existing, orgSlug2);
  }
});

// src/commands/login.ts
import * as p13 from "@clack/prompts";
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
  meta: { name: "login", description: "Sign in via browser" },
  async run() {
    const apiUrl = resolveLoginApiUrl();
    const webUrl = resolveLoginWebUrl(apiUrl);
    p13.intro("Tapehost login");
    let device;
    try {
      device = await createDeviceSession(apiUrl);
    } catch (error) {
      if (handleRequestError(error, apiUrl)) {
        return;
      }
      throw error;
    }
    const authUrl = browserLocalUrl(
      device.pollUrl.startsWith("http") ? device.pollUrl : `${webUrl}${device.pollUrl.startsWith("/") ? device.pollUrl : `/${device.pollUrl}`}`
    );
    p13.log.info(
      `Sign in in the browser (opening ${authUrl}). If it does not open, paste that URL into a browser.`
    );
    await open2(authUrl).catch(() => void 0);
    const spinner6 = p13.spinner();
    spinner6.start("Waiting for authorization\u2026");
    const result = await pollUntilDeviceComplete(device.code, apiUrl);
    if (result.status === "expired") {
      spinner6.stop("Login expired");
      p13.cancel("Code expired \u2014 run `tapehost login` again.");
      process.exit(1);
    }
    if (result.status !== "completed") {
      spinner6.stop("Login failed");
      p13.cancel("Authorization failed.");
      process.exit(1);
    }
    const sessionBase = {
      apiUrl: result.apiUrl,
      webUrl: browserLocalUrl(result.webUrl || webUrl),
      apiKey: result.apiKey
    };
    const completedApiUrl = resolveApiUrlFromEnvOrFile(sessionBase);
    const completedWebUrl = resolveWebUrlFromEnvOrFile(sessionBase);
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
    spinner6.stop("Logged in");
    const user = profile?.user;
    const name = user ? userFullName(user) : null;
    if (name) {
      p13.log.message(`Name: ${name}`);
    }
    const email = user?.email?.trim();
    if (email) {
      p13.log.message(`User: ${email}`);
    }
    p13.outro("");
  }
});

// src/commands/logout.ts
import * as p14 from "@clack/prompts";
import { defineCommand as defineCommand7 } from "citty";
var logoutCommand = defineCommand7({
  meta: { name: "logout", description: "Clear local credentials" },
  run() {
    clearAllCredentials();
    p14.outro("Logged out");
  }
});

// src/commands/operator.ts
import * as p15 from "@clack/prompts";
import { defineCommand as defineCommand8 } from "citty";
var operatorCommand = defineCommand8({
  meta: {
    name: "operator",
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
    const jsonOut = Boolean(args.json);
    if (!hasAuthCredentials()) {
      if (jsonOut) {
        console.log(JSON.stringify({ error: "not_signed_in" }));
        process.exit(1);
      }
      p15.intro("Publishing wallet");
      reportNotSignedIn();
      return;
    }
    if (!jsonOut) {
      p15.intro("Publishing wallet");
    }
    const load = async () => {
      const ctx = await resolveTapehostContext({
        orgSlug: resolveOrgSlugForAccountCommands(args)
      });
      const loadedMember = await ctx.client.user.get.query().catch(() => null);
      const loadedWallet = await ctx.client.operatorWallet.get.query().catch(() => null);
      const loadedBalances = loadedWallet ? await ctx.client.operatorWallet.balances.query().catch(() => null) : null;
      return {
        client: ctx.client,
        webUrl: ctx.webUrl,
        member: loadedMember,
        wallet: loadedWallet,
        balances: loadedBalances
      };
    };
    let client;
    let webUrl;
    let member;
    let initialWallet;
    let initialBalances;
    try {
      ({
        client,
        webUrl,
        member,
        wallet: initialWallet,
        balances: initialBalances
      } = jsonOut ? await load() : await withSpinner("Loading\u2026", load));
    } catch (error) {
      if (jsonOut) {
        console.log(JSON.stringify({ error: "not_signed_in" }));
        process.exit(1);
      }
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleUnauthorizedError(error)) {
        return;
      }
      throw error;
    }
    const role = member?.role ?? "member";
    const canProvision = role === "owner" || role === "admin";
    let wallet = initialWallet;
    if (!wallet && canProvision) {
      const spinner6 = p15.spinner();
      spinner6.start("Provisioning operator wallet\u2026");
      try {
        const ready = await client.operatorWallet.ensureReady.mutate();
        wallet = ready.wallet;
        spinner6.stop("Operator wallet ready");
      } catch (error) {
        spinner6.stop("Could not provision operator wallet");
        p15.cancel(
          error instanceof Error ? error.message : "Open the dashboard to finish setup"
        );
        p15.log.info(`${webUrl}/operator`);
        process.exit(1);
      }
    } else if (!wallet && !canProvision) {
      p15.cancel(
        "Operator wallet is not set up. Ask your organization owner to fund or provision it in the dashboard."
      );
      p15.log.info(`${webUrl}/operator`);
      process.exit(1);
    }
    let balances = initialBalances;
    if (!balances && wallet) {
      balances = await client.operatorWallet.balances.query();
    }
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
    p15.log.info(`Address: ${wallet.operatorAddress}`);
    const snapshots = balances?.snapshots ?? [];
    if (snapshots.length === 0) {
      p15.log.warn("No balance snapshots (refresh from dashboard if needed).");
    } else {
      p15.log.step("Balances");
      for (const snap of snapshots) {
        const bal = snap.status === "ok" && snap.balanceWei != null ? `${formatOkbWei(snap.balanceWei)} ${snap.nativeSymbol}` : "Unavailable";
        const low = snap.isLowBalance === true ? " (low)" : "";
        p15.log.message(`  ${snap.networkName}: ${bal}${low}`);
      }
    }
    p15.log.message(`Fund: ${fundUrl}`);
    p15.outro("");
  }
});

// src/commands/orgs.ts
import { defineCommand as defineCommand10, runCommand } from "citty";

// src/commands/orgs/list.ts
import * as p16 from "@clack/prompts";
import { defineCommand as defineCommand9 } from "citty";
function orgSlug(org) {
  return org.slug?.trim() || org.id;
}
function orgListTitle(count) {
  return `${count} Organization${count === 1 ? "" : "s"}`;
}
function printOrgBlock(row2) {
  p16.log.message(`Name: ${row2.name}`);
  p16.log.message(`Slug: ${row2.slug}`);
  p16.log.message(`Role: ${row2.role}`);
  if (row2.isDefault) {
    p16.log.message("Default: yes");
  }
}
var orgsListCommand = defineCommand9({
  meta: {
    name: "list",
    description: "List organizations you belong to"
  },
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
      p16.intro("Organizations");
      reportNotSignedIn();
      return;
    }
    const session = loadCliSession();
    const apiUrl = resolveApiUrlFromEnvOrFile(session);
    const apiKey = process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
    if (!apiKey?.trim()) {
      if (args.json) {
        console.log(JSON.stringify({ organizations: [], error: "not_signed_in" }));
        process.exit(1);
      }
      p16.intro("Organizations");
      reportNotSignedIn();
      return;
    }
    const client = createTapehostClient({ apiUrl, apiKey });
    try {
      const [organizations, active] = await withSpinner(
        "Loading organizations\u2026",
        () => Promise.all([
          client.organization.all.query(),
          client.organization.active.query()
        ]),
        { enabled: !args.json }
      );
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
      p16.intro(orgListTitle(rows.length));
      if (rows.length === 0) {
        p16.log.message("No organizations. Create or join one in the dashboard.");
        p16.outro("");
        return;
      }
      for (let i = 0; i < rows.length; i++) {
        if (i > 0) {
          p16.log.message("---");
        }
        printOrgBlock(rows[i]);
      }
      const defaultOrg = rows.find((row2) => row2.isDefault);
      if (defaultOrg) {
        p16.outro(
          `Default for deploy: ${defaultOrg.name} (${defaultOrg.slug})`
        );
      } else {
        p16.outro("");
      }
    } catch (error) {
      if (isNotSignedInError(error)) {
        if (args.json) {
          console.log(
            JSON.stringify({ organizations: [], error: "not_signed_in" })
          );
          process.exit(1);
        }
        reportNotSignedIn();
        return;
      }
      if (args.json) {
        console.log(
          JSON.stringify({
            organizations: [],
            error: error instanceof Error ? error.message : "request_failed"
          })
        );
        process.exit(1);
      }
      p16.cancel(
        error instanceof Error ? error.message : "Failed to list organizations"
      );
      process.exit(1);
    }
  }
});

// src/commands/orgs.ts
var orgsCommand = defineCommand10({
  meta: { name: "orgs", description: "Organization membership" },
  subCommands: {
    list: orgsListCommand
  },
  run(context) {
    const first = context.rawArgs.find((arg) => !arg.startsWith("-"));
    if (first === "list") {
      return;
    }
    return runCommand(orgsListCommand, { rawArgs: context.rawArgs });
  }
});

// src/commands/whoami.ts
import * as p17 from "@clack/prompts";
import { defineCommand as defineCommand11 } from "citty";
var whoamiCommand = defineCommand11({
  meta: { name: "whoami", description: "Show authenticated account" },
  async run() {
    p17.intro("Account");
    if (!hasAuthCredentials()) {
      reportNotSignedIn();
      return;
    }
    const session = loadCliSession();
    const apiUrl = resolveApiUrlFromEnvOrFile(session);
    try {
      const apiKey = process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
      if (!apiKey?.trim()) {
        throw new NotSignedInError();
      }
      const client = createTapehostClient({ apiUrl, apiKey });
      const profile = await withSpinner(
        "Fetching account\u2026",
        () => client.user.get.query()
      );
      if (!profile?.user) {
        reportNotSignedIn();
        return;
      }
      const user = profile.user;
      const name = userFullName(user);
      if (name) {
        p17.log.message(`Name: ${name}`);
      }
      const email = user.email?.trim();
      p17.log.message(`User: ${email || "Signed in"}`);
      const wallet = shortAddress(user.primaryWalletAddress);
      if (wallet) {
        p17.log.message(`Wallet: ${wallet}`);
      }
      p17.outro("");
    } catch (error) {
      if (error instanceof NotSignedInError) {
        reportNotSignedIn();
        return;
      }
      if (handleRequestError(error, apiUrl)) {
        return;
      }
      p17.log.message("Not signed in.");
      p17.log.info(
        error instanceof Error ? error.message : "Credentials are invalid or expired. Run `tapehost login`."
      );
      p17.outro("");
    }
  }
});

// src/index.ts
function isVersionArg(arg) {
  return arg === "--version" || arg === "-v" || arg === "-V";
}
var main = defineCommand12({
  meta: {
    name: "tapehost",
    description: "Tapehost CLI \u2014 deploy static apps to TapeOut DeWEB",
    version: "0.2.6"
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
  }
});
void (async () => {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0) {
    await printCliUsage(main);
    return;
  }
  if (rawArgs.length === 1 && isVersionArg(rawArgs[0])) {
    console.log("0.2.6");
    return;
  }
  if (rawArgs.includes("--help") || rawArgs.includes("-h") || rawArgs.includes("--version") || rawArgs.includes("-v") || rawArgs.includes("-V")) {
    await runMain(main, { rawArgs, showUsage: printCliUsage });
    return;
  }
  try {
    await runCommand2(main, { rawArgs });
  } catch (error) {
    if (handleNotSignedIn(error)) {
      process.exit(1);
      return;
    }
    if (handleRequestError(error)) {
      process.exit(1);
      return;
    }
    if (handleProjectAccessError(error)) {
      process.exit(1);
      return;
    }
    if (handleUnauthorizedError(error)) {
      process.exit(1);
      return;
    }
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
})();
//# sourceMappingURL=index.js.map