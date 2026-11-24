export interface SavvieResourceMetadata {
	organizationId: string;
	projectId: string;
	projectName: string;
	environmentId: string;
	environmentName: string;
	applicationId: string;
	applicationName: string;
	serviceName?: string;
}

const SAVVIE_LABEL_PREFIX = "savvie";

export const buildSavvieLabels = (
	metadata: SavvieResourceMetadata,
): Record<string, string> => ({
	[`${SAVVIE_LABEL_PREFIX}.organization.id`]: metadata.organizationId,
	[`${SAVVIE_LABEL_PREFIX}.project.id`]: metadata.projectId,
	[`${SAVVIE_LABEL_PREFIX}.project`]: metadata.projectName,
	[`${SAVVIE_LABEL_PREFIX}.environment.id`]: metadata.environmentId,
	[`${SAVVIE_LABEL_PREFIX}.environment`]: metadata.environmentName,
	[`${SAVVIE_LABEL_PREFIX}.application.id`]: metadata.applicationId,
	[`${SAVVIE_LABEL_PREFIX}.application`]: metadata.applicationName,
	...(metadata.serviceName
		? { [`${SAVVIE_LABEL_PREFIX}.service`]: metadata.serviceName }
		: {}),
});
