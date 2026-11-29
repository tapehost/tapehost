#!/usr/bin/env node

// src/index.ts
import { defineCommand as defineCommand9, runMain } from "citty";

// src/commands/deploy.ts
import * as p from "@clack/prompts";
import { defineCommand } from "citty";

// src/lib/config.ts
import fs from "fs";
import os from "os";
import path from "path";
var globalConfigDir = () => path.join(os.homedir(), ".config", "tapehost");
var globalCredentialsPath = () => path.join(globalConfigDir(), "credentials.json");
var projectLinkPath = (cwd = process.cwd()) => path.join(cwd, ".tapehost", "project.json");
function loadGlobalCredentials() {
  const filePath = globalCredentialsPath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!raw.apiUrl?.trim() || !raw.apiKey?.trim()) {
    return null;
  }
  return {
    apiUrl: raw.apiUrl.replace(/\/$/, ""),
    webUrl: (raw.webUrl || defaultWebUrl(raw.apiUrl)).replace(/\/$/, ""),
    apiKey: raw.apiKey.trim()
  };
}
function saveGlobalCredentials(creds) {
  fs.mkdirSync(globalConfigDir(), { recursive: true });
  fs.writeFileSync(
    globalCredentialsPath(),
    `${JSON.stringify(
      {
        apiUrl: creds.apiUrl.replace(/\/$/, ""),
        webUrl: creds.webUrl.replace(/\/$/, ""),
        apiKey: creds.apiKey
      },
      null,
      2
    )}
`
  );
}
function clearGlobalCredentials() {
  const filePath = globalCredentialsPath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
function loadProjectLink(cwd = process.cwd()) {
  const filePath = projectLinkPath(cwd);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!raw.applicationId?.trim() || !raw.projectId?.trim()) {
    return null;
  }
  return raw;
}
function saveProjectLink(link, cwd = process.cwd()) {
  const dir = path.dirname(projectLinkPath(cwd));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(projectLinkPath(cwd), `${JSON.stringify(link, null, 2)}
`);
}
function resolveCredentialsFromEnv() {
  const apiKey = process.env.TAPEHOST_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return { apiKey };
}
function resolveApiUrl() {
  return process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") || loadGlobalCredentials()?.apiUrl || "http://localhost:4000";
}
function resolveWebUrl() {
  return process.env.TAPEHOST_WEB_URL?.trim()?.replace(/\/$/, "") || loadGlobalCredentials()?.webUrl || defaultWebUrl(resolveApiUrl());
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
function projectDeploymentsUrl(projectId) {
  const base = resolveWebUrl();
  return `${base}/project/${projectId}?tab=deployments`;
}

// src/lib/gas-preflight.ts
function gasPreflightAckFromResult(result) {
  const digest = result.estimate.estimateDigest;
  if (!digest) {
    throw new Error("Gas preflight missing estimate digest");
  }
  return {
    estimateDigest: digest,
    proceedDespiteLowBalance: true
  };
}
function shouldBlockDeployWithoutAck(result) {
  if (result.estimate.status === "unavailable") {
    return true;
  }
  return result.requiresAcknowledgement === true;
}

// src/lib/find-new-deployment.ts
async function findNewestDeploymentAfter(client, applicationId, previousTopId) {
  const deadline = Date.now() + 6e4;
  while (Date.now() < deadline) {
    const list = await client.deployment.all.query({ applicationId });
    const top = list[0];
    if (top && top.deploymentId !== previousTopId) {
      return top.deploymentId;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error("Timed out waiting for deployment to appear in queue");
}
async function waitForDeploymentById(client, deploymentId, opts) {
  const pollMs = 1500;
  const timeoutMs = 45 * 60 * 1e3;
  const started = Date.now();
  let afterSeq = 0;
  const terminal = /* @__PURE__ */ new Set(["done", "error", "cancelled"]);
  while (Date.now() - started < timeoutMs) {
    const poll = await client.deployment.pollLogs.query({
      deploymentId,
      afterSeq
    });
    if (opts.showLogs) {
      for (const row of poll.lines) {
        opts.onLogLine?.(row.chunk);
      }
      afterSeq = poll.lastSeq;
    }
    if (terminal.has(poll.status)) {
      return { status: poll.status, errorMessage: poll.errorMessage };
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
  throw new Error("Deployment timed out");
}

// src/lib/trpc.ts
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
function hasAuthCredentials() {
  if (resolveCredentialsFromEnv()?.apiKey) {
    return true;
  }
  return Boolean(loadGlobalCredentials()?.apiKey?.trim());
}
function resolveApiKey() {
  const fromEnv = resolveCredentialsFromEnv()?.apiKey;
  if (fromEnv) {
    return fromEnv;
  }
  const stored = loadGlobalCredentials()?.apiKey;
  if (!stored) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY."
    );
  }
  return stored;
}
function createTapehostClient() {
  const apiUrl = resolveApiUrl();
  const apiKey = resolveApiKey();
  return createTRPCClient({
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        headers: () => ({
          "x-api-key": apiKey
        }),
        transformer: superjson
      })
    ]
  });
}

// src/commands/deploy.ts
var deployCommand = defineCommand({
  meta: { description: "Deploy linked application (GitHub source)" },
  args: {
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
    const link = loadProjectLink();
    if (!link) {
      p.cancel("No linked project. Run `tapehost link` or `tapehost init`.");
      process.exit(1);
    }
    const client = createTapehostClient();
    const networks = await client.deployment.listDeploymentNetworks.query();
    const networkProfile = args.prod ? "operator-mainnet-fork" : "operator-testnet-1952";
    const allowed = networks.some((n) => n.networkProfile === networkProfile);
    if (!allowed) {
      p.cancel(
        args.prod ? "Mainnet deploy is not enabled on this host." : "Testnet deploy is not available."
      );
      process.exit(1);
    }
    if (args.prod) {
      const ok = await p.confirm({
        message: "Deploy to mainnet? This can incur real OKB gas fees on X Layer."
      });
      if (p.isCancel(ok) || !ok) {
        p.cancel("Cancelled");
        process.exit(0);
      }
    }
    const before = await client.deployment.all.query({
      applicationId: link.applicationId
    });
    const previousTopId = before[0]?.deploymentId ?? null;
    let preflight = null;
    try {
      preflight = await client.deploymentGas.preflight.mutate({
        applicationId: link.applicationId,
        networkProfile
      });
    } catch (error) {
      p.cancel(
        error instanceof Error ? error.message : "Gas preflight failed"
      );
      process.exit(1);
    }
    if (preflight.estimate.status === "unavailable") {
      p.cancel("Gas estimate unavailable. Try again later.");
      process.exit(1);
    }
    if (shouldBlockDeployWithoutAck(preflight)) {
      const ok = await p.confirm({
        message: "Operator wallet balance may be low for this deploy. Continue anyway?"
      });
      if (p.isCancel(ok) || !ok) {
        p.cancel("Cancelled");
        process.exit(0);
      }
      await client.deploymentGas.preflight.mutate({
        applicationId: link.applicationId,
        networkProfile,
        proceedDespiteLowBalance: true
      });
    }
    const gasPreflightAck = gasPreflightAckFromResult(preflight);
    const useRedeploy = before.some((d) => d.status === "done");
    p.intro(args.prod ? "Deploy (mainnet)" : "Deploy (testnet)");
    const spinner4 = p.spinner();
    spinner4.start("Starting deployment\u2026");
    if (useRedeploy) {
      await client.application.redeploy.mutate({
        applicationId: link.applicationId,
        networkProfile,
        gasPreflightAck
      });
    } else {
      await client.application.deploy.mutate({
        applicationId: link.applicationId,
        networkProfile,
        gasPreflightAck
      });
    }
    const deploymentId = await findNewestDeploymentAfter(
      client,
      link.applicationId,
      previousTopId
    );
    if (args.logs) {
      spinner4.stop("Building\u2026");
      const result2 = await waitForDeploymentById(client, deploymentId, {
        showLogs: true,
        onLogLine: (line) => process.stdout.write(`${line}
`)
      });
      finishDeploy(link.projectId, deploymentId, networkProfile, result2.status);
      if (result2.status === "error") {
        p.cancel(result2.errorMessage || "Deployment failed");
        process.exit(1);
      }
      return;
    }
    spinner4.message("Deployment in progress\u2026");
    const result = await waitForDeploymentById(client, deploymentId, {});
    spinner4.stop(
      result.status === "done" ? "Deployment complete" : `Deployment ${result.status}`
    );
    await finishDeploy(
      link.projectId,
      deploymentId,
      networkProfile,
      result.status
    );
    if (result.status === "error") {
      p.cancel(result.errorMessage || "Deployment failed");
      process.exit(1);
    }
  }
});
async function finishDeploy(projectId, deploymentId, networkProfile, status) {
  const client = createTapehostClient();
  const dash = projectDeploymentsUrl(projectId);
  p.log.info(`Dashboard: ${dash}`);
  p.log.info(`Deployment: ${deploymentId}`);
  p.log.info(`Network: ${networkProfile}`);
  p.log.info(`Status: ${status}`);
  if (status === "done") {
    try {
      const access = await client.deployment.tapeAccess.query({ deploymentId });
      if (access.tapeUrl) {
        p.log.success(`Tape URL: ${access.tapeUrl}`);
      } else if (access.containerViewerUrl) {
        p.log.success(`Viewer: ${access.containerViewerUrl}`);
      }
    } catch {
    }
  }
  p.outro("");
}

// src/commands/deployments.ts
import * as p2 from "@clack/prompts";
import { defineCommand as defineCommand2 } from "citty";
var deploymentsCommand = defineCommand2({
  meta: { description: "List deployments for the linked application" },
  async run() {
    const link = loadProjectLink();
    if (!link) {
      p2.cancel("No linked project.");
      process.exit(1);
    }
    const client = createTapehostClient();
    const list = await client.deployment.all.query({
      applicationId: link.applicationId
    });
    if (list.length === 0) {
      p2.outro("No deployments yet.");
      return;
    }
    p2.intro("Deployments");
    const rows = list.slice(0, 20).map((d) => ({
      id: d.deploymentId.slice(0, 8),
      status: d.status,
      title: (d.title || "").slice(0, 40),
      created: d.createdAt?.slice(0, 19) ?? ""
    }));
    console.table(rows);
    p2.outro("");
  }
});

// src/commands/init.ts
import * as p3 from "@clack/prompts";
import open from "open";
import { defineCommand as defineCommand3 } from "citty";

// src/lib/slug.ts
function slugify(name) {
  return name.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]+/gu, "").replace(/[\s_]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}

// src/commands/init.ts
var initCommand = defineCommand3({
  meta: { description: "Create a serverless DeWEB project and link this directory" },
  async run() {
    const client = createTapehostClient();
    const providers = await client.github.githubProviders.query();
    if (providers.length === 0) {
      p3.log.warn("No GitHub account connected.");
      const connect = await client.github.connectPlatformGithub.mutate({
        additionalInstallation: true
      });
      if (connect.installUrl) {
        p3.log.info(`Open to connect GitHub:
${connect.installUrl}`);
        await open(connect.installUrl).catch(() => void 0);
      }
      p3.cancel("Connect GitHub in the dashboard, then run `tapehost init` again.");
      process.exit(1);
    }
    const githubId = await p3.select({
      message: "GitHub account",
      options: providers.map((g) => ({
        value: g.githubId,
        label: g.gitProvider?.name || g.githubId
      }))
    });
    if (p3.isCancel(githubId)) {
      p3.cancel("Cancelled");
      process.exit(0);
    }
    const repos = await client.github.getGithubRepositories.query({
      githubId: String(githubId)
    });
    if (repos.length === 0) {
      p3.cancel("No repositories found for this installation.");
      process.exit(1);
    }
    const repo = await p3.select({
      message: "Repository",
      options: repos.map((r) => ({
        value: r.full_name,
        label: r.full_name
      }))
    });
    if (p3.isCancel(repo)) {
      p3.cancel("Cancelled");
      process.exit(0);
    }
    const [owner, name] = String(repo).split("/");
    const repoMeta = repos.find((r) => r.full_name === repo);
    const defaultBranch = repoMeta?.default_branch || "main";
    const branches = await client.github.getGithubBranches.query({
      githubId: String(githubId),
      owner,
      repository: name
    });
    const branchNames = branches.length > 0 ? branches.map((b) => typeof b === "string" ? b : b.name) : [defaultBranch];
    const branch = await p3.select({
      message: "Branch",
      options: branchNames.map((b) => ({
        value: b,
        label: b
      }))
    });
    if (p3.isCancel(branch)) {
      p3.cancel("Cancelled");
      process.exit(0);
    }
    const projectName = await p3.text({
      message: "Project name",
      placeholder: name,
      defaultValue: name,
      validate: (v) => v?.trim() ? void 0 : "Required"
    });
    if (p3.isCancel(projectName)) {
      p3.cancel("Cancelled");
      process.exit(0);
    }
    const buildPath = await p3.text({
      message: "Root directory",
      placeholder: "/",
      defaultValue: "/"
    });
    if (p3.isCancel(buildPath)) {
      p3.cancel("Cancelled");
      process.exit(0);
    }
    const spinner4 = p3.spinner();
    spinner4.start("Creating project\u2026");
    const created = await client.project.create.mutate({
      name: String(projectName).trim(),
      description: ""
    });
    const projectId = created.project.projectId;
    const environmentId = created.environment.environmentId;
    const appSlug = slugify(String(projectName));
    const app = await client.application.create.mutate({
      name: String(projectName).trim(),
      appName: appSlug,
      description: "",
      environmentId,
      tapeoutServiceKind: "deweb_frontend"
    });
    await client.application.saveGithubProvider.mutate({
      applicationId: app.applicationId,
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
      applicationId: app.applicationId,
      projectId,
      environmentId,
      defaultNetwork: "operator-testnet-1952"
    });
    spinner4.stop("Project created");
    const web = resolveWebUrl();
    p3.log.success(`Dashboard: ${web}/project/${projectId}?tab=deployments`);
    p3.outro(
      `Linked ${app.appName}. Run \`tapehost deploy\` to publish from GitHub.`
    );
  }
});

// src/commands/inspect.ts
import * as p4 from "@clack/prompts";
import { defineCommand as defineCommand4 } from "citty";
var inspectCommand = defineCommand4({
  meta: { description: "Inspect a deployment" },
  args: {
    deploymentId: {
      type: "positional",
      description: "Deployment ID",
      required: true
    }
  },
  async run({ args }) {
    const link = loadProjectLink();
    if (!link) {
      p4.cancel("No linked project.");
      process.exit(1);
    }
    const deploymentId = String(args.deploymentId);
    const client = createTapehostClient();
    const list = await client.deployment.all.query({
      applicationId: link.applicationId
    });
    const row = list.find(
      (d) => d.deploymentId === deploymentId || d.deploymentId.startsWith(deploymentId)
    );
    if (!row) {
      p4.cancel("Deployment not found for linked application.");
      process.exit(1);
    }
    p4.intro(row.deploymentId);
    p4.log.info(`Status: ${row.status}`);
    if (row.title) p4.log.info(`Title: ${row.title}`);
    if (row.createdAt) p4.log.info(`Created: ${row.createdAt}`);
    if (row.networkProfile) p4.log.info(`Network: ${row.networkProfile}`);
    if (row.status === "done") {
      const access = await client.deployment.tapeAccess.query({
        deploymentId: row.deploymentId
      });
      if (access.tapeUrl) p4.log.success(`Tape URL: ${access.tapeUrl}`);
      if (access.containerViewerUrl) {
        p4.log.info(`Viewer: ${access.containerViewerUrl}`);
      }
    }
    if (row.errorMessage) {
      p4.log.warn(row.errorMessage);
    }
    p4.outro("");
  }
});

// src/commands/link.ts
import * as p5 from "@clack/prompts";
import { defineCommand as defineCommand5 } from "citty";
var linkCommand = defineCommand5({
  meta: { description: "Link directory to a Tapehost application" },
  async run() {
    const client = createTapehostClient();
    const existing = loadProjectLink();
    p5.intro("Link project");
    const applicationId = await p5.text({
      message: "Application ID",
      placeholder: existing?.applicationId,
      initialValue: existing?.applicationId,
      validate: (v) => v?.trim() ? void 0 : "Required"
    });
    if (p5.isCancel(applicationId)) {
      p5.cancel("Cancelled");
      process.exit(0);
    }
    const app = await client.application.one.query({
      applicationId: String(applicationId).trim()
    });
    const link = {
      applicationId: app.applicationId,
      projectId: app.environment.projectId,
      environmentId: app.environmentId,
      defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952"
    };
    saveProjectLink(link);
    p5.outro(`Linked ${app.appName} (${app.applicationId})`);
  }
});

// src/commands/login.ts
import * as p6 from "@clack/prompts";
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
function persistDeviceLogin(result) {
  saveGlobalCredentials({
    apiUrl: result.apiUrl,
    webUrl: browserLocalUrl(result.webUrl || resolveWebUrl()),
    apiKey: result.apiKey
  });
}

// src/commands/login.ts
var loginCommand = defineCommand6({
  meta: { description: "Sign in via browser" },
  async run() {
    const apiUrl = resolveApiUrl();
    const webUrl = resolveWebUrl();
    p6.intro("Tapehost login");
    const device = await createDeviceSession(apiUrl);
    const authUrl = browserLocalUrl(
      device.pollUrl.startsWith("http") ? device.pollUrl : `${webUrl}${device.pollUrl.startsWith("/") ? device.pollUrl : `/${device.pollUrl}`}`
    );
    p6.log.info(
      `Opening browser to sign in and link the CLI.
If it does not open, visit:
${authUrl}`
    );
    await open2(authUrl).catch(() => void 0);
    const spinner4 = p6.spinner();
    spinner4.start("Waiting for authorization\u2026");
    const result = await pollUntilDeviceComplete(device.code, apiUrl);
    if (result.status === "expired") {
      spinner4.stop("Login expired");
      p6.cancel("Code expired \u2014 run `tapehost login` again.");
      process.exit(1);
    }
    if (result.status !== "completed") {
      spinner4.stop("Login failed");
      p6.cancel("Authorization failed.");
      process.exit(1);
    }
    persistDeviceLogin(result);
    spinner4.stop("Logged in");
    const client = createTapehostClient();
    const profile = await client.user.get.query();
    const email = profile?.user?.email ?? profile?.user?.primaryWalletAddress;
    p6.outro(email ? `Signed in as ${email}` : "Signed in");
  }
});

// src/commands/logout.ts
import * as p7 from "@clack/prompts";
import { defineCommand as defineCommand7 } from "citty";
var logoutCommand = defineCommand7({
  meta: { description: "Clear local credentials" },
  run() {
    clearGlobalCredentials();
    p7.outro("Logged out");
  }
});

// src/commands/whoami.ts
import * as p8 from "@clack/prompts";
import { defineCommand as defineCommand8 } from "citty";
var whoamiCommand = defineCommand8({
  meta: { description: "Show authenticated account" },
  async run() {
    p8.intro("whoami");
    if (!hasAuthCredentials()) {
      p8.log.message("Not signed in.");
      p8.log.info(
        `Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`
      );
      p8.outro("");
      return;
    }
    try {
      const client = createTapehostClient();
      const profile = await client.user.get.query();
      if (!profile?.user) {
        p8.log.message("Not signed in.");
        p8.log.info("Run `tapehost login`.");
        p8.outro("");
        return;
      }
      const lines = [
        `User: ${profile.user.email || profile.user.id}`,
        profile.user.primaryWalletAddress ? `Wallet: ${profile.user.primaryWalletAddress}` : null
      ].filter(Boolean);
      for (const line of lines) {
        p8.log.info(line);
      }
      p8.outro("");
    } catch {
      p8.log.message("Not signed in.");
      p8.log.info("Credentials are invalid or expired. Run `tapehost login`.");
      p8.outro("");
    }
  }
});

// src/index.ts
var main = defineCommand9({
  meta: {
    name: "tapehost",
    description: "Tapehost CLI \u2014 deploy static apps to TapeOut DeWEB"
  },
  subCommands: {
    init: initCommand,
    login: loginCommand,
    logout: logoutCommand,
    whoami: whoamiCommand,
    link: linkCommand,
    deploy: deployCommand,
    deployments: deploymentsCommand,
    inspect: inspectCommand
  }
});
runMain(main);
//# sourceMappingURL=index.js.map