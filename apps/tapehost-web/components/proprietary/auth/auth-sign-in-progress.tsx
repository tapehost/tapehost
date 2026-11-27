"use client";

import { Loader2 } from "lucide-react";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";

type AuthSignInProgressContextValue = {
	message: string | null;
	setMessage: (message: string | null) => void;
};

const AuthSignInProgressContext =
	createContext<AuthSignInProgressContextValue | null>(null);

export const AuthSignInProgressProvider = ({
	children,
}: {
	children: ReactNode;
}) => {
	const [message, setMessage] = useState<string | null>(null);
	const value = useMemo(
		() => ({
			message,
			setMessage,
		}),
		[message],
	);
	return (
		<AuthSignInProgressContext.Provider value={value}>
			{children}
		</AuthSignInProgressContext.Provider>
	);
};

export const useAuthSignInProgress = () => {
	const ctx = useContext(AuthSignInProgressContext);
	const setMessage = ctx?.setMessage;

	const begin = useCallback(
		(text: string) => {
			setMessage?.(text);
		},
		[setMessage],
	);

	const end = useCallback(() => {
		setMessage?.(null);
	}, [setMessage]);

	return { message: ctx?.message ?? null, begin, end };
};

export const AuthSignInProgressOverlay = () => {
	const { message } = useAuthSignInProgress();
	if (!message) {
		return null;
	}
	return (
		<div
			className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-background/90 px-6 py-8 backdrop-blur-sm"
			aria-live="polite"
			aria-busy
		>
			<Loader2 className="size-8 animate-spin text-primary" />
			<p className="text-center text-sm text-muted-foreground">{message}</p>
		</div>
	);
};