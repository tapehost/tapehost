export const LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN = "local-dev-deployment-worker";

export function resolveSavvieApiUrl(
	env: NodeJS.ProcessEnv = process.env,
): string {
	const explicit = env.SAVVIE_API_URL?.trim();
	if (explicit) {
		return explicit.replace(/\/$/, "");
	}
	const host = env.SAVVIE_API_HOST?.trim() || "127.0.0.1";
	const port = env.SAVVIE_API_PORT?.trim() || "4000";
	return `http://${host}:${port}`;
}

export function resolveOperatorSigningToken(
	env: NodeJS.ProcessEnv = process.env,
): string | undefined {
	return (
		env.SAVVIE_OPERATOR_SIGNING_TOKEN?.trim() ||
		env.DEPLOYMENT_WORKER_TOKEN?.trim() ||
		undefined
	);
}

/** Ensures deweb-deployer can call POST /internal/operator-signing/sign. */
const X_LAYER_TESTNET_RPC_DEFAULT =
	"https://xlayertestrpc.okx.com/terigon";

/** Public X Layer testnet RPCs lag behind block explorers; prefer the Terigon mirror path. */
export function harmonizeXLayerTestnetRpc(
	env: NodeJS.ProcessEnv = process.env,
): void {
	const raw = env.X_LAYER_TESTNET_RPC?.trim();
	if (!raw) {
		env.X_LAYER_TESTNET_RPC = X_LAYER_TESTNET_RPC_DEFAULT;
		return;
	}
	if (raw === "https://testrpc.xlayer.tech") {
		env.X_LAYER_TESTNET_RPC = "https://testrpc.xlayer.tech/terigon";
	}
}

export function harmonizeOperatorPublishEnv(
	env: NodeJS.ProcessEnv = process.env,
): void {
	harmonizeXLayerTestnetRpc(env);
	if (!env.SAVVIE_API_URL?.trim()) {
		env.SAVVIE_API_URL = resolveSavvieApiUrl(env);
	}
	if (
		env.NODE_ENV !== "production" &&
		!env.DEPLOYMENT_WORKER_TOKEN?.trim() &&
		!env.SAVVIE_OPERATOR_SIGNING_TOKEN?.trim()
	) {
		env.DEPLOYMENT_WORKER_TOKEN =
			env.SAVVIE_LOCAL_DEPLOYMENT_WORKER_TOKEN?.trim() ||
			LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN;
	}
}

export function dewebPublisherChildEnv(
	base: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
	harmonizeOperatorPublishEnv(base);
	const token = resolveOperatorSigningToken(base);
	return {
		...base,
		SAVVIE_API_URL: resolveSavvieApiUrl(base),
		...(token
			? {
					DEPLOYMENT_WORKER_TOKEN:
						base.DEPLOYMENT_WORKER_TOKEN?.trim() || token,
					SAVVIE_OPERATOR_SIGNING_TOKEN:
						base.SAVVIE_OPERATOR_SIGNING_TOKEN?.trim() || token,
				}
			: {}),
	};
}

function isOperatorPublishProfile(profile: string): boolean {
	return (
		profile === "operator-testnet-1952" ||
		profile === "operator-delegated-fork"
	);
}

export function assertOperatorPublishEnvForProfile(
	profile: string,
	env: NodeJS.ProcessEnv = process.env,
): void {
	if (!isOperatorPublishProfile(profile)) {
		return;
	}
	harmonizeOperatorPublishEnv(env);
	if (!resolveOperatorSigningToken(env)) {
		throw new Error(
			"DeWEB operator publish requires DEPLOYMENT_WORKER_TOKEN or SAVVIE_OPERATOR_SIGNING_TOKEN in savvie-api env (see apps/savvie-api/.env.example)",
		);
	}
}