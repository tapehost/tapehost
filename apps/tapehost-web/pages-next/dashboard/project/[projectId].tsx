import type { ReactElement } from "react";
import { ServerlessProjectDetail } from "@/components/dashboard/projects/serverless-project-detail";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

const ProjectPage = () => {
	return <ServerlessProjectDetail />;
};

export default ProjectPage;

ProjectPage.getLayout = (page: ReactElement) => {
	return <DashboardLayout>{page}</DashboardLayout>;
};