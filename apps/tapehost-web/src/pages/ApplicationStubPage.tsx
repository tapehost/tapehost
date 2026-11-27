import { useParams } from "react-router-dom";
import { StubPage } from "./StubPage";

export const ApplicationStubPage = () => {
	const { applicationId, projectId, environmentId } = useParams();
	return (
		<StubPage
			title={`Application ${applicationId ?? ""} (project ${projectId ?? ""} / env ${environmentId ?? ""})`}
			procedures={[
				"application.one",
				"github.githubProviders",
				"project.one",
				"environment.one",
				"settings.isServerless",
				"user.getPermissions",
			]}
		/>
	);
};