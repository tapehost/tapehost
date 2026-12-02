import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { projectDeploymentsUrl } from "../lib/dashboard-url";
import { absoluteTapeHref } from "../lib/tape-access-url";
import { runDeployGasPreflight } from "../lib/deploy-gas-preflight";
import {
  findNewestDeploymentAfter,
  waitForDeploymentById,
} from "../lib/find-new-deployment";
import fs from "node:fs";
import { ensureProjectLink } from "../lib/ensure-project-link";
import {
  assertLinkedProjectInOrg,
  ORG_ARGS,
  resolveOrgSlugFromArgs,
  resolveTapehostContext,
} from "../lib/org-context";
import { zipProjectDirectory } from "../lib/project-zip";
import { uploadCliSource } from "../lib/upload-cli-source";
import { createStderrStatus } from "../lib/stderr-status";
import type { TapehostClient } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";

type NetworkProfile = "operator-testnet-1952" | "operator-mainnet-fork";

export const deployCommand = defineCommand({
  meta: {
    description: "Deploy this directory (CLI upload or linked GitHub project)",
  },
  args: {
    ...ORG_ARGS,
    prod: {
      type: "boolean",
      description: "Deploy to mainnet profile",
      default: false,
    },
    logs: {
      type: "boolean",
      description: "Stream build logs in the terminal",
      default: false,
    },
  },
  async run({ args }) {
    p.intro(args.prod ? "Deploy (mainnet)" : "Deploy (testnet)");

    let client: TapehostClient;
    let webUrl: string;
    let orgSlug: string;
    let apiUrl: string;
    let apiKey: string;
    let link: Awaited<ReturnType<typeof ensureProjectLink>>;
    let project: Awaited<ReturnType<TapehostClient["project"]["one"]["query"]>>;
    let networkProfile: NetworkProfile;
    let previousTopId: string | null;
    let before: Awaited<
      ReturnType<TapehostClient["deployment"]["allByProject"]["query"]>
    >;

    try {
      ({
        client,
        webUrl,
        orgSlug,
        apiUrl,
        apiKey,
        link,
        project,
        networkProfile,
        previousTopId,
        before,
      } = await withSpinner("Preparing deploy…", async () => {
        const ctx = await resolveTapehostContext({
          orgSlug: resolveOrgSlugFromArgs(args),
        });
        const resolvedLink = await ensureProjectLink(ctx.client);
        await assertLinkedProjectInOrg(
          ctx.client,
          resolvedLink.projectId,
          ctx.orgSlug,
        );
        const resolvedProject = await ctx.client.project.one.query({
          projectId: resolvedLink.projectId,
        });
        const networks =
          await ctx.client.deployment.listDeploymentNetworks.query();
        const profile: NetworkProfile = args.prod
          ? "operator-mainnet-fork"
          : "operator-testnet-1952";
        const allowed = networks.some((n) => n.networkProfile === profile);
        if (!allowed) {
          throw new Error(
            args.prod
              ? "Mainnet deploy is not enabled on this host."
              : "Testnet deploy is not available.",
          );
        }
        const deploymentHistory =
          await ctx.client.deployment.allByProject.query({
            projectId: resolvedLink.projectId,
          });
        return {
          ...ctx,
          link: resolvedLink,
          project: resolvedProject,
          networkProfile: profile,
          previousTopId: deploymentHistory[0]?.deploymentId ?? null,
          before: deploymentHistory,
        };
      }));
    } catch (error) {
      p.cancel(error instanceof Error ? error.message : "Prepare failed");
      process.exit(1);
    }

    const useCliSource = project.sourceType === "cli";
    if (useCliSource && args.prod) {
      p.cancel("CLI directory deploy is testnet-only for now. Omit --prod.");
      process.exit(1);
    }

    if (args.prod) {
      const ok = await p.confirm({
        message:
          "Deploy to mainnet? This can incur real OKB gas fees on X Layer.",
      });
      if (p.isCancel(ok) || !ok) {
        p.cancel("Cancelled");
        process.exit(0);
      }
    }

    const { gasPreflightAck } = await runDeployGasPreflight(client, {
      projectId: link.projectId,
      networkProfile,
      webUrl,
    });

    const useRedeploy =
      !useCliSource && before.some((d) => d.status === "done");

    const spinner = p.spinner();
    let deploymentId: string;

    if (useCliSource) {
      spinner.start("Reserving deployment…");
      const reserved = await client.project.reserveCliDeploy.mutate({
        projectId: link.projectId,
        networkProfile,
        gasPreflightAck,
      });
      deploymentId = reserved.deploymentId;
      spinner.stop("Packing source…");
      const packSpinner = p.spinner();
      packSpinner.start("Creating zip…");
      const zipPath = await zipProjectDirectory();
      try {
        packSpinner.stop("Uploading…");
        const uploadSpinner = p.spinner();
        uploadSpinner.start("Uploading source…");
        await uploadCliSource(deploymentId, zipPath, {
          apiUrl,
          apiKey,
          orgSlug: resolveOrgSlugFromArgs(args),
        });
        uploadSpinner.stop("Queueing build…");
        await client.project.commitCliDeploy.mutate({
          projectId: link.projectId,
          deploymentId,
          gasPreflightAck,
          networkProfile,
        });
      } finally {
        fs.unlink(zipPath, () => undefined);
      }
    } else {
      spinner.start("Starting deployment…");
      if (useRedeploy) {
        await client.project.redeploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck,
        });
      } else {
        await client.project.deploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck,
        });
      }
      spinner.stop("Deployment queued");
      deploymentId = await withSpinner("Waiting for deployment ID…", () =>
        findNewestDeploymentAfter(client, link.projectId, previousTopId),
      );
    }

    p.log.success("Deployment queued");
    const dash = projectDeploymentsUrl(link.projectId, webUrl);
    p.log.info(`Dashboard: ${dash}`);
    p.log.info(`Deployment: ${deploymentId}`);
    if (!args.logs) {
      p.log.message(
        "Live logs: open the dashboard, or use `tapehost deploy --logs`.",
      );
    }

    if (args.logs) {
      p.log.step("Build logs");
      const buildStatus = createStderrStatus("Building…");
      buildStatus.start();
      let result: Awaited<ReturnType<typeof waitForDeploymentById>>;
      try {
        result = await waitForDeploymentById(
          client,
          deploymentId,
          link.projectId,
          {
            showLogs: true,
            onLogLine: (line) => {
              buildStatus.setLabel("Building…");
              buildStatus.beforeLogLine();
              process.stdout.write(`${line}\n`);
              buildStatus.afterLogLine();
            },
            onAuthBlip: () => buildStatus.setLabel("Building… (reconnecting)"),
          },
        );
      } finally {
        buildStatus.stop();
      }
      if (result.status === "done") {
        p.log.success("Deployment complete");
      } else {
        p.log.warn(`Deployment ${result.status}`);
      }
      finishDeploy(
        client,
        link.projectId,
        deploymentId,
        networkProfile,
        result.status,
        webUrl,
        { skipIds: true },
      );
      if (result.status === "error") {
        p.cancel(result.errorMessage || "Deployment failed");
        process.exit(1);
      }
      return;
    }

    const waitSpinner = p.spinner();
    waitSpinner.start("Waiting for completion…");
    const result = await waitForDeploymentById(
      client,
      deploymentId,
      link.projectId,
      {},
    );
    waitSpinner.stop(
      result.status === "done"
        ? "Deployment complete"
        : `Deployment ${result.status}`,
    );
    await finishDeploy(
      client,
      link.projectId,
      deploymentId,
      networkProfile,
      result.status,
      webUrl,
      { skipIds: true },
    );
    if (result.status === "error") {
      p.cancel(result.errorMessage || "Deployment failed");
      process.exit(1);
    }
  },
});

async function finishDeploy(
  client: TapehostClient,
  projectId: string,
  deploymentId: string,
  networkProfile: NetworkProfile,
  status: string,
  webUrl: string,
  opts?: { skipIds?: boolean },
) {
  if (!opts?.skipIds) {
    p.log.info(`Dashboard: ${projectDeploymentsUrl(projectId, webUrl)}`);
    p.log.info(`Deployment: ${deploymentId}`);
  }
  p.log.info(`Network: ${networkProfile}`);
  p.log.info(`Status: ${status}`);
  if (status === "done") {
    try {
      const access = await withSpinner("Fetching tape URL…", () =>
        client.deployment.tapeAccess.query({ deploymentId }),
      );
      const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
      const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
      if (tapeLink) {
        p.log.success(`Tape URL: ${tapeLink}`);
      } else if (viewerLink) {
        p.log.success(`Viewer: ${viewerLink}`);
      }
    } catch {
      // optional
    }
  }
  p.outro("");
}
