import { Suspense } from "react";
import { NextPagesRoutes } from "./routes/next-pages";

export const App = () => (
	<Suspense fallback={null}>
		<NextPagesRoutes />
	</Suspense>
);