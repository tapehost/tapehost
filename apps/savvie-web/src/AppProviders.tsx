import "@/styles/globals.css";

import { ThemeProvider } from "next-themes";
import NextTopLoader from "nextjs-toploader";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";
import { SearchCommand } from "@/components/dashboard/search-command";
import { Analytics } from "@/components/shared/analytics";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api, createTrpcClient } from "@/utils/api";

export type PageWithLayout = {
	getLayout?: (page: ReactElement) => ReactNode;
	theme?: string;
};

export const AppProviders = ({ children }: { children: ReactNode }) => {
	const queryClient = useQueryClient();
	const [trpcClient] = useState(() => createTrpcClient());

	return (
		<api.Provider client={trpcClient} queryClient={queryClient}>
			<TooltipProvider>
				<ThemeProvider
					attribute="class"
					defaultTheme="system"
					enableSystem
					disableTransitionOnChange
				>
					<NextTopLoader color="hsl(var(--sidebar-ring))" />
					<Analytics />
					<Toaster richColors />
					<SearchCommand />
					{children}
					{import.meta.env.DEV && (
						<ReactQueryDevtools
							initialIsOpen={false}
							buttonPosition="bottom-left"
						/>
					)}
				</ThemeProvider>
			</TooltipProvider>
		</api.Provider>
	);
};