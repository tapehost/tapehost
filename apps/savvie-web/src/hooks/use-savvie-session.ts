import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";

export const SAVVIE_SESSION_QUERY_KEY = ["savvie-session"] as const;

export type SavvieSessionCache = {
	session: NonNullable<
		Awaited<ReturnType<typeof authClient.getSession>>["data"]
	>["session"];
	primaryWalletAddress: string | null;
};

export const fetchSavvieSession = async (): Promise<SavvieSessionCache | null> => {
	const { data, error } = await authClient.getSession();
	if (error) {
		throw error;
	}
	if (!data?.session) {
		return null;
	}
	const user = data.user as { primaryWalletAddress?: string | null } | undefined;
	return {
		session: data.session,
		primaryWalletAddress: user?.primaryWalletAddress?.trim() || null,
	};
};

export const clearSavvieSessionCache = (queryClient: QueryClient) => {
	queryClient.setQueryData<SavvieSessionCache | null>(
		SAVVIE_SESSION_QUERY_KEY,
		null,
	);
};

export const useSavvieSession = () => {
	const query = useQuery({
		queryKey: SAVVIE_SESSION_QUERY_KEY,
		queryFn: fetchSavvieSession,
		staleTime: 30_000,
		refetchOnWindowFocus: true,
	});

	return {
		...query,
		hasSession: Boolean(query.data?.session),
		sessionWalletAddress: query.data?.primaryWalletAddress ?? null,
	};
};

export const useInvalidateSavvieSession = () => {
	const queryClient = useQueryClient();
	return async () => {
		await queryClient.invalidateQueries({ queryKey: SAVVIE_SESSION_QUERY_KEY });
	};
};