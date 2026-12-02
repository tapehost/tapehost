import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { runDeployGasPreflight } from "../lib/deploy-gas-preflight";
import {
  printDeploymentDashboard,
  printDeploymentTapeLinks,
} from "../lib/deployment-links";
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
import { handleNotSignedIn } from "../lib/cli-auth";
import { handleProjectAccessError } from "../lib/cli-request-error";
import type { TapehostClient } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";
import {
  deploymentStatusLabel,
} from "../lib/cli-labels";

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
      } = await (async () => {
        const ctx = await resolveTapehostContext({
          orgSlug: resolveOrgSlugFromArgs(args),
        });
        const resolvedLink = await ensureProjectLink(ctx.client, {
          orgSlug: ctx.orgSlug,
        });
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
      })());
    } catch (error) {
      if (handleNotSignedIn(error)) {
        return;
      }
      if (handleProjectAccessError(error)) {
        return;
      }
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

    let deploymentId: string;

    if (useCliSource) {
      deploymentId = await withSpinner("Uploading and queueing…", async () => {
        const reserved = await client.project.reserveCliDeploy.mutate({
          projectId: link.projectId,
          networkProfile,
          gasPreflightAck,
        });
        const id = reserved.deploymentId;
        const zipPath = await zipProjectDirectory();
        try {
          await uploadCliSource(id, zipPath, {
            apiUrl,
            apiKey,
            orgSlug: resolveOrgSlugFromArgs(args),
          });
          await client.project.commitCliDeploy.mutate({
            projectId: link.projectId,
            deploymentId: id,
            gasPreflightAck,
            networkProfile,
          });
        } finally {
          fs.unlink(zipPath, () => undefined);
        }
        return id;
      });
    } else {
      deploymentId = await withSpinner("Starting deployment…", async () => {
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
        return findNewestDeploymentAfter(
          client,
          link.projectId,
          previousTopId,
        );
      });
    }

    p.log.success("Deployment queued");
    printDeploymentDashboard(link.projectId, webUrl);
    await printDeploymentTapeLinks(client, deploymentId, webUrl);
    if (!args.logs) {
      p.log.message("Tip: `tapehost deploy --logs` streams build output.");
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
        p.log.warn(deploymentStatusLabel(result.status));
      }
      finishDeploy(
        client,
        link.projectId,
        deploymentId,
        networkProfile,
        result.status,
        webUrl,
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
        : deploymentStatusLabel(result.status),
    );
    await finishDeploy(
      client,
      link.projectId,
      deploymentId,
      networkProfile,
      result.status,
      webUrl,
    );
    if (result.status === "error") {
      p.cancel(result.errorMessage || "Deployment failed");
      process.exit(1);
    }
  },
});

async function finishDeploy(
  client: TapehostClient,
  _projectId: string,
  deploymentId: string,
  _networkProfile: NetworkProfile,
  status: string,
  webUrl: string,
) {
  const hasTape = await printDeploymentTapeLinks(
    client,
    deploymentId,
    webUrl,
  );
  const outro =
    status === "done" && hasTape
      ? "Live on Tape"
      : deploymentStatusLabel(status);
  p.outro(outro);
}
