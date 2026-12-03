import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { formatOkbWei } from "../lib/format-okb-wei";
import {
	ORG_ARGS,
	resolveOrgSlugForAccountCommands,
	resolveTapehostContext,
} from "../lib/org-context";
import { handleUnauthorizedError } from "../lib/cli-request-error";
import { handleNotSignedIn, reportNotSignedIn } from "../lib/cli-auth";
import { hasAuthCredentials } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";

export const operatorCommand = defineCommand({
	meta: {
		name: "operator",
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
		const jsonOut = Boolean(args.json);

		if (!hasAuthCredentials()) {
			if (jsonOut) {
				console.log(JSON.stringify({ error: "not_signed_in" }));
				process.exit(1);
			}
			p.intro("Publishing wallet");
			reportNotSignedIn();
			return;
		}

		if (!jsonOut) {
			p.intro("Publishing wallet");
		}

		const load = async () => {
			const ctx = await resolveTapehostContext({
				orgSlug: resolveOrgSlugForAccountCommands(args),
			});
			const loadedMember = await ctx.client.user.get
				.query()
				.catch(() => null);
			const loadedWallet = await ctx.client.operatorWallet.get
				.query()
				.catch(() => null);
			const loadedBalances = loadedWallet
				? await ctx.client.operatorWallet.balances
						.query()
						.catch(() => null)
				: null;
			return {
				client: ctx.client,
				webUrl: ctx.webUrl,
				member: loadedMember,
				wallet: loadedWallet,
				balances: loadedBalances,
			};
		};

		let client: Awaited<ReturnType<typeof load>>["client"];
		let webUrl: string;
		let member: Awaited<ReturnType<typeof load>>["member"];
		let initialWallet: Awaited<ReturnType<typeof load>>["wallet"];
		let initialBalances: Awaited<ReturnType<typeof load>>["balances"];

		try {
			({
				client,
				webUrl,
				member,
				wallet: initialWallet,
				balances: initialBalances,
			} = jsonOut ? await load() : await withSpinner("Loading…", load));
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
						fundUrl,
					},
					null,
					2,
				),
			);
			return;
		}

		p.log.info(`Address: ${wallet!.operatorAddress}`);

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

		p.log.message(`Fund: ${fundUrl}`);
		p.outro("");
	},
});