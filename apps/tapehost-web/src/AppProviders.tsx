import "@/styles/globals.css";

import { ThemeProvider } from "next-themes";
import NextTopLoader from "nextjs-toploader";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";
import { RainbowKitProvider } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi/config";
import { SearchCommand } from "@/components/dashboard/search-command";
import { ApplySystemTheme } from "@/components/shared/apply-system-theme";
import { Analytics } from "@/components/shared/analytics";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WalletTapehostSyncProvider } from "@/src/providers/wallet-tapehost-sync-provider";
import { api, createTrpcClient } from "@/utils/api";

export type PageWithLayout = {
	getLayout?: (page: ReactElement) => ReactNode;
	theme?: string;
};

export const AppProviders = ({ children }: { children: ReactNode }) => {
	const queryClient = useQueryClient();
	const [trpcClient] = useState(() => createTrpcClient());

	return (
		<WagmiProvider config={wagmiConfig} queryClient={queryClient}>
			<RainbowKitProvider modalSize="compact">
		<api.Provider client={trpcClient} queryClient={queryClient}>
			<WalletTapehostSyncProvider>
			<TooltipProvider>
				<ThemeProvider
					attribute="class"
					defaultTheme="system"
					enableSystem
					disableTransitionOnChange
				>
					<ApplySystemTheme />
					<NextTopLoader color="hsl(var(--sidebar-ring))" />
					<Analytics />
					<Toaster richColors />
					<SearchCommand />
					{children}
					{import.meta.env.DEV && (
						<ReactQueryDevtools
							initialIsOpen={false}
							buttonPosition="bottom-right"
						/>
					)}
				</ThemeProvider>
			</TooltipProvider>
			</WalletTapehostSyncProvider>
		</api.Provider>
			</RainbowKitProvider>
		</WagmiProvider>
	);
};