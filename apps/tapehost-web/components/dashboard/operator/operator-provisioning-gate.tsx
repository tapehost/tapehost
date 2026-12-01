import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import { TRPCClientError } from "@trpc/client";
import { api } from "@/utils/api";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { OperatorProvisioningScreen } from "./operator-provisioning-screen";

type GateState = "idle" | "provisioning" | "error";

type Props = {
	children: ReactNode;
};

export const OperatorProvisioningGate = ({ children }: Props) => {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const {
		isAuthenticated,
		hasConfirmedSession,
		isFetched: sessionResolved,
		isFetching: sessionRefetching,
		isPending: sessionPending,
	} = useTapehostSession();
	const utils = api.useUtils();
	const provisionStarted = useRef(false);

	const [gateState, setGateState] = useState<GateState>("idle");
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [supportReference, setSupportReference] = useState<string | null>(null);

	const walletQueryEnabled = walletAuthEnabled && isAuthenticated;

	const {
		data: wallet,
		isPending: walletPending,
		isError: walletQueryErrored,
		error: walletQueryError,
	} = api.operatorWallet.get.useQuery(undefined, {
		enabled: walletQueryEnabled,
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: 30 * 60_000,
		refetchOnMount: true,
		refetchOnWindowFocus: false,
		retry: false,
	});

	const { mutateAsync: ensureReady, isPending: ensureBusy } =
		api.operatorWallet.ensureReady.useMutation();

	const runProvisioning = useCallback(async () => {
		setGateState("provisioning");
		setErrorMessage(null);
		setSupportReference(null);

		try {
			const result = await ensureReady();
			await utils.operatorWallet.get.setData(undefined, result.wallet);
			setGateState("idle");
			provisionStarted.current = false;
		} catch (err) {
			setGateState("error");
			provisionStarted.current = false;
			if (err instanceof TRPCClientError) {
				setErrorMessage(err.message);
			} else if (err instanceof Error) {
				setErrorMessage(err.message);
			} else {
				setErrorMessage("Operator setup failed. Try again.");
			}
			const refMatch =
				err instanceof TRPCClientError
					? err.message.match(/ref (op-[a-f0-9]+)/i)
					: null;
			setSupportReference(refMatch?.[1] ?? null);
		}
	}, [ensureReady, utils.operatorWallet.get]);

	useEffect(() => {
		if (!walletAuthEnabled) {
			return;
		}
		if (sessionRefetching || sessionPending || !sessionResolved) {
			return;
		}
		if (!isAuthenticated) {
			void router.replace("/login");
		}
	}, [
		walletAuthEnabled,
		isAuthenticated,
		sessionResolved,
		sessionRefetching,
		sessionPending,
		router,
	]);

	useEffect(() => {
		if (!walletQueryEnabled) {
			provisionStarted.current = false;
			return;
		}
		if (walletQueryErrored) {
			provisionStarted.current = false;
			if (
				walletQueryError instanceof TRPCClientError &&
				walletQueryError.data?.code === "UNAUTHORIZED"
			) {
				void utils.user.session.invalidate().then(() => {
					window.location.reload();
				});
			}
			return;
		}
		if (wallet) {
			provisionStarted.current = false;
			return;
		}
		if (walletPending) {
			return;
		}
		if (provisionStarted.current) {
			return;
		}
		provisionStarted.current = true;
		void runProvisioning();
	}, [
		walletQueryEnabled,
		wallet,
		walletPending,
		walletQueryErrored,
		walletQueryError,
		utils.user.session,
		runProvisioning,
	]);

	if (!walletAuthEnabled) {
		return <>{children}</>;
	}

	if (!isAuthenticated) {
		return <DashboardShellSkeleton />;
	}

	if (!hasConfirmedSession && (sessionRefetching || sessionPending)) {
		return <DashboardShellSkeleton />;
	}

	if (wallet) {
		return <>{children}</>;
	}

	if (walletPending) {
		return <>{children}</>;
	}

	if (gateState === "error") {
		return (
			<OperatorProvisioningScreen
				busy={false}
				errorMessage={errorMessage}
				supportReference={supportReference}
				onRetry={() => {
					provisionStarted.current = true;
					void runProvisioning();
				}}
			/>
		);
	}

	if (gateState === "provisioning" || ensureBusy) {
		return (
			<OperatorProvisioningScreen
				busy
				errorMessage={null}
				supportReference={null}
				onRetry={() => {
					provisionStarted.current = true;
					void runProvisioning();
				}}
			/>
		);
	}

	return <>{children}</>;
};