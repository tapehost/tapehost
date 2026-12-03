import { createTRPCRouter } from "../api/trpc";
import { adminRouter } from "./routers/admin";
import { builderRouter } from "./routers/builder";
import { bitbucketRouter } from "./routers/bitbucket";
import { cliDeviceRouter } from "./routers/cli-device";
import { deploymentRouter } from "./routers/deployment";
import { deploymentGasRouter } from "./routers/deployment-gas";
import { dewebSiteMigrationRouter } from "./routers/deweb-site-migration";
import { gitProviderRouter } from "./routers/git-provider";
import { giteaRouter } from "./routers/gitea";
import { githubRouter } from "./routers/github";
import { gitlabRouter } from "./routers/gitlab";
import { notificationRouter } from "./routers/notification";
import { operatorWalletRouter } from "./routers/operator-wallet";
import { organizationRouter } from "./routers/organization";
import { licenseKeyRouter } from "./routers/proprietary/license-key";
import { whitelabelingRouter } from "./routers/proprietary/whitelabeling";
import { projectRouter } from "./routers/project";
import { settingsRouter } from "./routers/settings";
import { stripeRouter } from "./routers/stripe";
import { tagRouter } from "./routers/tag";
import { userRouter } from "./routers/user";

/** Serverless org-first control plane API surface. */
export const appRouter = createTRPCRouter({
	admin: adminRouter,
	bitbucket: bitbucketRouter,
	builder: builderRouter,
	cliDevice: cliDeviceRouter,
	deployment: deploymentRouter,
	deploymentGas: deploymentGasRouter,
	dewebSiteMigration: dewebSiteMigrationRouter,
	gitProvider: gitProviderRouter,
	gitea: giteaRouter,
	github: githubRouter,
	gitlab: gitlabRouter,
	licenseKey: licenseKeyRouter,
	notification: notificationRouter,
	operatorWallet: operatorWalletRouter,
	organization: organizationRouter,
	project: projectRouter,
	settings: settingsRouter,
	stripe: stripeRouter,
	tag: tagRouter,
	user: userRouter,
	whitelabeling: whitelabelingRouter,
});

export type AppRouter = typeof appRouter;