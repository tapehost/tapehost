/** Matches apps/savvie-build/internal/job.Spec (JSON). */
export type SavvieBuildJobSpec = {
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

/** Subset of apps/savvie-build/internal/job.Result. */
export type SavvieBuildJobResult = {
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
};

/** Subset of apps/deweb-deployer/deployer/publish/types.go PublishResult. */
export type DewebPublishResult = {
	deploymentId: string;
	profile: string;
	chainId?: number;
	container: string;
	siteRegistry?: string;
	processor?: string;
	tokenId?: string;
	opener?: string;
	publishedAt?: string;
	transactionHashes?: string[];
	partialFailure?: boolean;
	files?: { path: string; verified: boolean; txHash?: string }[];
};