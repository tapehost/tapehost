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
const SAVVIE_SESSION_FETCH_TIMEOUT_MS = 10_000;

const withSessionFetchTimeout = async <T>(
	promise: Promise<T>,
): Promise<T | "timeout"> =>
	Promise.race([
		promise,
		new Promise<"timeout">((resolve) =>
			setTimeout(() => resolve("timeout"), SAVVIE_SESSION_FETCH_TIMEOUT_MS),
		),
	]);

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
	const result = await withSessionFetchTimeout(authClient.getSession());
	if (result === "timeout") {
		persistSavvieSession(null);
		return null;
	}
	const { data, error } = result;
	if (error) {
		persistSavvieSession(null);
		return null;
	}
	if (!data?.session) {
		persistSavvieSession(null);
		return null;
	}
	const user = data.user as { primaryWalletAddress?: string | null } | undefined;
	const sessionCache = {
		session: data.session,
		primaryWalletAddress: user?.primaryWalletAddress?.trim() || null,
	};
	persistSavvieSession(sessionCache);
	return sessionCache;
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
		refetchOnMount: "always",
	});

	const sessionKnown = query.isFetched || query.isError;
	const resolvedData = sessionKnown
		? (query.data ?? null)
		: (readPersistedSavvieSession() ?? null);
	const confirmedSession = sessionKnown ? (query.data ?? null) : null;

	return {
		...query,
		sessionKnown,
		hasSession: Boolean(sessionKnown ? query.data?.session : resolvedData?.session),
		/** Session from the server only — use for redirects, not cached sessionStorage. */
		hasConfirmedSession: Boolean(confirmedSession?.session),
		sessionWalletAddress: (sessionKnown ? query.data : resolvedData)
			?.primaryWalletAddress ?? null,
	};
};

export const useInvalidateSavvieSession = () => {
	const queryClient = useQueryClient();
	return async () => {
		await queryClient.invalidateQueries({ queryKey: SAVVIE_SESSION_QUERY_KEY });
	};
};