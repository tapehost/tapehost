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
	/** From getSession user — used before `user.get` hydrates profile image. */
	image: string | null;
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
		const parsed = JSON.parse(raw) as Partial<TapehostSessionCache>;
		if (!parsed.session) {
			return undefined;
		}
		return {
			session: parsed.session,
			primaryWalletAddress: parsed.primaryWalletAddress ?? null,
			image: parsed.image ?? null,
		};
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

export class TapehostSessionFetchError extends Error {
	constructor(
		readonly reason: "timeout" | "network",
		message?: string,
	) {
		super(message ?? reason);
		this.name = "TapehostSessionFetchError";
	}
}

export const fetchTapehostSession = async (): Promise<TapehostSessionCache | null> => {
	const result = await withSessionFetchTimeout(authClient.getSession());
	if (result === "timeout") {
		throw new TapehostSessionFetchError(
			"timeout",
			"Session check timed out — try again.",
		);
	}
	const { data, error } = result;
	if (error) {
		throw new TapehostSessionFetchError(
			"network",
			error.message ?? "Session check failed",
		);
	}
	if (!data?.session) {
		persistTapehostSession(null);
		return null;
	}
	const user = data.user as {
		primaryWalletAddress?: string | null;
		image?: string | null;
	} | undefined;
	const sessionCache = {
		session: data.session,
		primaryWalletAddress: user?.primaryWalletAddress?.trim() || null,
		image: user?.image?.trim() || null,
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
		placeholderData: (previousData) => previousData,
	});

	const persisted = readPersistedTapehostSession() ?? null;
	const sessionKnown = query.isFetched || query.isError;
	const serverDeniedSession = sessionKnown && query.data === null;

	const resolvedSession =
		query.data ?? (serverDeniedSession ? null : persisted);

	const hasConfirmedSession = Boolean(query.data?.session);

	/** Signed-in for layout, gates, and wallet sync (includes cache while getSession reconciles). */
	const hasSession = Boolean(
		query.data?.session ??
			(!serverDeniedSession && resolvedSession?.session),
	);

	/** Route guards: trust server denial; otherwise session + cache during fetch/errors. */
	const isAuthenticated = Boolean(
		query.data?.session ??
			(!serverDeniedSession &&
				(query.isFetching || query.isPending || !sessionKnown) &&
				resolvedSession?.session),
	);

	return {
		...query,
		sessionKnown,
		hasSession,
		hasConfirmedSession,
		isAuthenticated,
		sessionWalletAddress: resolvedSession?.primaryWalletAddress ?? null,
		sessionUserImage: resolvedSession?.image ?? null,
	};
};

export const useInvalidateTapehostSession = () => {
	const queryClient = useQueryClient();
	return async () => {
		await queryClient.invalidateQueries({ queryKey: TAPEHOST_SESSION_QUERY_KEY });
	};
};