import { Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { DashboardLegacyRedirect } from "./routes/dashboard-legacy-redirect";
import { NextPagesRoutes } from "./routes/next-pages";

export const App = () => (
	<Suspense fallback={null}>
		<Routes>
			<Route path="/dashboard/*" element={<DashboardLegacyRedirect />} />
		</Routes>
		<NextPagesRoutes />
	</Suspense>
);