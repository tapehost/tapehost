import type { ReactElement } from "react";
import { CreateServerlessProject } from "@/components/dashboard/projects/create-serverless-project";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

const NewProject = () => {
	return <CreateServerlessProject />;
};

export default NewProject;

NewProject.getLayout = (page: ReactElement) => {
	return <DashboardLayout>{page}</DashboardLayout>;
};