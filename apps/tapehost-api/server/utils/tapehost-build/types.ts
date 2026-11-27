/** Matches apps/tapehost-build/internal/job.Spec (JSON). */
export type TapehostBuildJobSpec = {
	deploymentId: string;
	projectId: string;
	sourceZipPath?: string;
	sourceDirPath?: string;
	rootDirectory?: string;
	networkProfile?: string;
	installCommand?: string;
	buildCommand?: string;
	outputDirectory?: string;
	nodeVersion?: string;
	workspaceRoot: string;
	artifactRoot: string;
};

/** Subset of apps/tapehost-build/internal/job.Result. */
export type TapehostBuildJobResult = {
	manifest: {
		frameworkDetected: string;
		artifactSha256: string;
		totalSize: number;
		fileCount: number;
	};
	bundleRef: string;
	manifestRef: string;
};

/** Matches apps/deweb-deployer/deployer/publish_site_cli.go PublishSiteSpec. */
export type DewebPublishSpec = {
	artifactDir: string;
	deploymentId: string;
	profile?: string;
	fallbackPath?: string;
	repoRoot?: string;
	privateKey?: string;
	applicationId?: string;
	queueId?: string;
	operatorWalletId?: string;
	operatorAddress?: string;
	container?: string;
	processor?: string;
	tokenId?: string;
	siteRegistry?: string;
	opener?: string;
	idempotencyKey?: string;
	containerPolicy?: "new-per-deployment" | "reuse-existing";
	tapeBindOnly?: boolean;
};

/** Subset of apps/deweb-deployer/deployer/publish/types.go PublishResult. */
export type DewebPublishResult = {
	deploymentId: string;
	profile: string;
	chainId?: number;
	container: string;
	siteRegistry?: string;
	factory?: string;
	processor?: string;
	tokenId?: string;
	opener?: string;
	publishedAt?: string;
	transactionHashes?: string[];
	partialFailure?: boolean;
	files?: { path: string; verified: boolean; txHash?: string }[];
	tapeBinding?: {
		status: string;
		tapeName?: string;
		cpuIndex?: number;
		domainBinding?: string;
		bindTxHash?: string;
		paidUntilUnix?: number;
		bindMonths?: number;
		bindValueWei?: string;
		error?: string;
		attemptedAt?: string;
	};
	tapeUrlReady?: boolean;
};