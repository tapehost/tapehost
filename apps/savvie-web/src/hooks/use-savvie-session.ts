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

const SAVVIE_SESSION_STORAGE_KEY = "savvie-session-v1";

function readPersistedSavvieSession(): SavvieSessionCache | undefined {
	if (typeof sessionStorage === "undefined") {
		return undefined;
	}
	try {
		const raw = sessionStorage.getItem(SAVVIE_SESSION_STORAGE_KEY);
		if (!raw) {
			return undefined;
		}
		return JSON.parse(raw) as SavvieSessionCache;
	} catch {
		return undefined;
	}
}

function persistSavvieSession(data: SavvieSessionCache | null): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	if (data?.session) {
		sessionStorage.setItem(SAVVIE_SESSION_STORAGE_KEY, JSON.stringify(data));
	} else {
		sessionStorage.removeItem(SAVVIE_SESSION_STORAGE_KEY);
	}
}

export const fetchSavvieSession = async (): Promise<SavvieSessionCache | null> => {
	const { data, error } = await authClient.getSession();
	if (error) {
		throw error;
	}
	if (!data?.session) {
		persistSavvieSession(null);
		return null;
	}
	const user = data.user as { primaryWalletAddress?: string | null } | undefined;
	const result = {
		session: data.session,
		primaryWalletAddress: user?.primaryWalletAddress?.trim() || null,
	};
	persistSavvieSession(result);
	return result;
};

export const clearSavvieSessionCache = (queryClient: QueryClient) => {
	persistSavvieSession(null);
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
		initialData: readPersistedSavvieSession,
		initialDataUpdatedAt: 0,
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