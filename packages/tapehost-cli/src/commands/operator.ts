import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { resolveApiUrl } from "../lib/config";
import { formatOkbWei } from "../lib/format-okb-wei";
import {
	ORG_ARGS,
	resolveOrgSlugFromArgs,
	resolveTapehostContext,
} from "../lib/org-context";
import { hasAuthCredentials } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";

export const operatorCommand = defineCommand({
	meta: {
		description:
			"Show publishing (operator) wallet address and on-chain balances",
	},
	args: {
		...ORG_ARGS,
		json: {
			type: "boolean",
			description: "Output JSON",
			default: false,
		},
	},
	async run({ args }) {
		if (!hasAuthCredentials()) {
			p.log.message("Not signed in.");
			p.log.info(
				`Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`,
			);
			process.exit(1);
		}

		const jsonOut = Boolean(args.json);
		const { client, webUrl } = await withSpinner(
			"Connecting…",
			() =>
				resolveTapehostContext({
					orgSlug: resolveOrgSlugFromArgs(args),
				}),
			{ enabled: !jsonOut },
		);
		const member = await withSpinner(
			"Loading account…",
			() => client.user.get.query().catch(() => null),
			{ enabled: !jsonOut },
		);
		const role = member?.role ?? "member";
		const canProvision = role === "owner" || role === "admin";

		let wallet = await withSpinner(
			"Loading operator wallet…",
			() => client.operatorWallet.get.query().catch(() => null),
			{ enabled: !jsonOut },
		);

		if (!wallet && canProvision) {
			const spinner = p.spinner();
			spinner.start("Provisioning operator wallet…");
			try {
				const ready = await client.operatorWallet.ensureReady.mutate();
				wallet = ready.wallet;
				spinner.stop("Operator wallet ready");
			} catch (error) {
				spinner.stop("Could not provision operator wallet");
				p.cancel(
					error instanceof Error
						? error.message
						: "Open the dashboard to finish setup",
				);
				p.log.info(`${webUrl}/operator`);
				process.exit(1);
			}
		} else if (!wallet && !canProvision) {
			p.cancel(
				"Operator wallet is not set up. Ask your organization owner to fund or provision it in the dashboard.",
			);
			p.log.info(`${webUrl}/operator`);
			process.exit(1);
		}

		const balances = await withSpinner(
			"Loading balances…",
			() => client.operatorWallet.balances.query(),
			{ enabled: !jsonOut },
		);
		const fundUrl = `${webUrl}/operator`;

		if (args.json) {
			console.log(
				JSON.stringify(
					{
						wallet,
						balances,
						fundUrl,
					},
					null,
					2,
				),
			);
			return;
		}

		p.intro("Operator wallet");
		p.log.info(`Address: ${wallet!.operatorAddress}`);
		p.log.info(`Chain ID: ${wallet!.chainId}`);
		p.log.info(`Status: ${wallet!.status}`);

		const snapshots = balances?.snapshots ?? [];
		if (snapshots.length === 0) {
			p.log.warn("No balance snapshots (refresh from dashboard if needed).");
		} else {
			p.log.step("Balances");
			for (const snap of snapshots) {
				const bal =
					snap.status === "ok" && snap.balanceWei != null
						? `${formatOkbWei(snap.balanceWei)} ${snap.nativeSymbol}`
						: "Unavailable";
				const low = snap.isLowBalance === true ? " (low)" : "";
				p.log.message(`  ${snap.networkName}: ${bal}${low}`);
			}
		}

		p.log.info(`Fund: ${fundUrl}`);
		p.outro("");
	},
});