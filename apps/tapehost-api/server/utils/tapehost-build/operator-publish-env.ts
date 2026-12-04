export const LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN = "local-dev-deployment-worker";

export function resolveTapehostApiUrl(
	env: NodeJS.ProcessEnv = process.env,
): string {
	const explicit = env.TAPEHOST_API_URL?.trim();
	if (explicit) {
		return explicit.replace(/\/$/, "");
	}
	const host = env.TAPEHOST_API_HOST?.trim() || "127.0.0.1";
	const port = env.TAPEHOST_API_PORT?.trim() || "4000";
	return `http://${host}:${port}`;
}

export function resolveOperatorSigningToken(
	env: NodeJS.ProcessEnv = process.env,
): string | undefined {
	return (
		env.TAPEHOST_OPERATOR_SIGNING_TOKEN?.trim() ||
		env.DEPLOYMENT_WORKER_TOKEN?.trim() ||
		undefined
	);
}

/** Ensures deweb-deployer can call POST /internal/operator-signing/sign. */
const X_LAYER_TESTNET_RPC_DEFAULT =
	"https://xlayertestrpc.okx.com/terigon";

const X_LAYER_MAINNET_RPC_DEFAULT = "https://xlayerrpc.okx.com";

/** Prefer OKX node for operator publishes when unset (receipts/indexing). */
export function harmonizeXLayerMainnetRpc(
	env: NodeJS.ProcessEnv = process.env,
): void {
	if (!env.X_LAYER_MAINNET_RPC?.trim()) {
		env.X_LAYER_MAINNET_RPC = X_LAYER_MAINNET_RPC_DEFAULT;
	}
}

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
	harmonizeXLayerMainnetRpc(env);
	if (!env.TAPEHOST_API_URL?.trim()) {
		env.TAPEHOST_API_URL = resolveTapehostApiUrl(env);
	}
	if (
		env.NODE_ENV !== "production" &&
		!env.DEPLOYMENT_WORKER_TOKEN?.trim() &&
		!env.TAPEHOST_OPERATOR_SIGNING_TOKEN?.trim()
	) {
		env.DEPLOYMENT_WORKER_TOKEN =
			env.TAPEHOST_LOCAL_DEPLOYMENT_WORKER_TOKEN?.trim() ||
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
		TAPEHOST_API_URL: resolveTapehostApiUrl(base),
		...(token
			? {
					DEPLOYMENT_WORKER_TOKEN:
						base.DEPLOYMENT_WORKER_TOKEN?.trim() || token,
					TAPEHOST_OPERATOR_SIGNING_TOKEN:
						base.TAPEHOST_OPERATOR_SIGNING_TOKEN?.trim() || token,
				}
			: {}),
	};
}

function isOperatorPublishProfile(profile: string): boolean {
	return (
		profile === "operator-testnet-1952" ||
		profile === "operator-mainnet-196" ||
		profile === "operator-mainnet-fork"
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
			"DeWEB operator publish requires DEPLOYMENT_WORKER_TOKEN or TAPEHOST_OPERATOR_SIGNING_TOKEN in tapehost-api env (see apps/tapehost-api/.env.example)",
		);
	}
}