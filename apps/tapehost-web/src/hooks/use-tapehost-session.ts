import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";

export const TAPEHOST_SESSION_QUERY_KEY = ["tapehost-session"] as const;

export type TapehostSessionCache = {
	session: NonNullable<
		Awaited<ReturnType<typeof authClient.getSession>>["data"]
	>["session"];
	primaryWalletAddress: string | null;
};

const TAPEHOST_SESSION_STORAGE_KEY = "tapehost-session-v1";
const TAPEHOST_SESSION_FETCH_TIMEOUT_MS = 10_000;

const withSessionFetchTimeout = async <T>(
	promise: Promise<T>,
): Promise<T | "timeout"> =>
	Promise.race([
		promise,
		new Promise<"timeout">((resolve) =>
			setTimeout(() => resolve("timeout"), TAPEHOST_SESSION_FETCH_TIMEOUT_MS),
		),
	]);

function readPersistedTapehostSession(): TapehostSessionCache | undefined {
	if (typeof sessionStorage === "undefined") {
		return undefined;
	}
	try {
		const raw = sessionStorage.getItem(TAPEHOST_SESSION_STORAGE_KEY);
		if (!raw) {
			return undefined;
		}
		return JSON.parse(raw) as TapehostSessionCache;
	} catch {
		return undefined;
	}
}

function persistTapehostSession(data: TapehostSessionCache | null): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	if (data?.session) {
		sessionStorage.setItem(TAPEHOST_SESSION_STORAGE_KEY, JSON.stringify(data));
	} else {
		sessionStorage.removeItem(TAPEHOST_SESSION_STORAGE_KEY);
	}
}

export const fetchTapehostSession = async (): Promise<TapehostSessionCache | null> => {
	const result = await withSessionFetchTimeout(authClient.getSession());
	if (result === "timeout") {
		persistTapehostSession(null);
		return null;
	}
	const { data, error } = result;
	if (error) {
		persistTapehostSession(null);
		return null;
	}
	if (!data?.session) {
		persistTapehostSession(null);
		return null;
	}
	const user = data.user as { primaryWalletAddress?: string | null } | undefined;
	const sessionCache = {
		session: data.session,
		primaryWalletAddress: user?.primaryWalletAddress?.trim() || null,
	};
	persistTapehostSession(sessionCache);
	return sessionCache;
};

export const clearTapehostSessionCache = (queryClient: QueryClient) => {
	persistTapehostSession(null);
	queryClient.setQueryData<TapehostSessionCache | null>(
		TAPEHOST_SESSION_QUERY_KEY,
		null,
	);
};

export const useTapehostSession = () => {
	const query = useQuery({
		queryKey: TAPEHOST_SESSION_QUERY_KEY,
		queryFn: fetchTapehostSession,
		staleTime: 30_000,
		refetchOnWindowFocus: true,
		refetchOnMount: "always",
	});

	const sessionKnown = query.isFetched || query.isError;
	const resolvedData = sessionKnown
		? (query.data ?? null)
		: (readPersistedTapehostSession() ?? null);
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

export const useInvalidateTapehostSession = () => {
	const queryClient = useQueryClient();
	return async () => {
		await queryClient.invalidateQueries({ queryKey: TAPEHOST_SESSION_QUERY_KEY });
	};
};