import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { App } from "./App";
import { AppProviders } from "./AppProviders";

class RootErrorBoundary extends Component<
	{ children: ReactNode },
	{ error: Error | null }
> {
	state = { error: null as Error | null };

	static getDerivedStateFromError(error: Error) {
		return { error };
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error("Root render error:", error, info.componentStack);
	}

	render() {
		if (this.state.error) {
			return (
				<div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-zinc-950 p-6 text-center text-zinc-100">
					<p className="text-lg font-medium">Something went wrong.</p>
					<p className="max-w-md text-sm text-zinc-400">{this.state.error.message}</p>
					<button
						type="button"
						className="rounded-md border border-zinc-600 px-4 py-2 text-sm"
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

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			refetchOnWindowFocus: false,
			retry: 0,
		},
	},
});

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<BrowserRouter>
				<RootErrorBoundary>
					<AppProviders>
						<App />
					</AppProviders>
				</RootErrorBoundary>
			</BrowserRouter>
		</QueryClientProvider>
	</StrictMode>,
);