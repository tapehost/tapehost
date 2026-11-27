export interface TapehostResourceMetadata {
	organizationId: string;
	projectId: string;
	projectName: string;
	environmentId: string;
	environmentName: string;
	applicationId: string;
	applicationName: string;
	serviceName?: string;
}

const TAPEHOST_LABEL_PREFIX = "tapehost";

export const buildTapehostLabels = (
	metadata: TapehostResourceMetadata,
): Record<string, string> => ({
	[`${TAPEHOST_LABEL_PREFIX}.organization.id`]: metadata.organizationId,
	[`${TAPEHOST_LABEL_PREFIX}.project.id`]: metadata.projectId,
	[`${TAPEHOST_LABEL_PREFIX}.project`]: metadata.projectName,
	[`${TAPEHOST_LABEL_PREFIX}.environment.id`]: metadata.environmentId,
	[`${TAPEHOST_LABEL_PREFIX}.environment`]: metadata.environmentName,
	[`${TAPEHOST_LABEL_PREFIX}.application.id`]: metadata.applicationId,
	[`${TAPEHOST_LABEL_PREFIX}.application`]: metadata.applicationName,
	...(metadata.serviceName
		? { [`${TAPEHOST_LABEL_PREFIX}.service`]: metadata.serviceName }
		: {}),
});
