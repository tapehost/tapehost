import { Component, type ReactNode, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { DashboardLegacyRedirect } from "./routes/dashboard-legacy-redirect";
import { NextPagesRoutes } from "./routes/next-pages";

class AppErrorBoundary extends Component<
	{ children: ReactNode },
	{ error: Error | null }
> {
	state = { error: null as Error | null };

	static getDerivedStateFromError(error: Error) {
		return { error };
	}

	render() {
		if (this.state.error) {
			return (
				<div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground">
					<p className="text-lg font-medium">Something went wrong loading this page.</p>
					<p className="max-w-md text-sm text-muted-foreground">
						{this.state.error.message}
					</p>
					<button
						type="button"
						className="rounded-md border border-border px-4 py-2 text-sm"
						onClick={() => window.location.reload()}
					>
						Reload
					</button>
				</div>
			);
		}
		return this.props.children;
	}
}

export const App = () => (
	<AppErrorBoundary>
	<Suspense
		fallback={
			<div className="flex min-h-svh items-center justify-center bg-background p-6">
				<AuthPageSkeleton />
			</div>
		}
	>
		<Routes>
			<Route path="/dashboard/*" element={<DashboardLegacyRedirect />} />
		</Routes>
		<NextPagesRoutes />
	</Suspense>
	</AppErrorBoundary>
);