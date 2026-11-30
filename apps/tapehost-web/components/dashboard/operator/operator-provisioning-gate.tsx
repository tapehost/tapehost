import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import { TRPCClientError } from "@trpc/client";
import { authClient } from "@/lib/auth-client";
import { api } from "@/utils/api";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { OperatorProvisioningScreen } from "./operator-provisioning-screen";

type GateState = "idle" | "provisioning" | "error";

type Props = {
	children: ReactNode;
};

export const OperatorProvisioningGate = ({ children }: Props) => {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { hasSession, isFetched: sessionResolved } = useTapehostSession();
	const utils = api.useUtils();
	const provisionStarted = useRef(false);

	const [gateState, setGateState] = useState<GateState>("idle");
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [supportReference, setSupportReference] = useState<string | null>(null);

	const walletQueryEnabled =
		walletAuthEnabled && sessionResolved && hasSession;

	const { data: wallet, isPending: walletPending } =
		api.operatorWallet.get.useQuery(undefined, {
			enabled: walletQueryEnabled,
			staleTime: Number.POSITIVE_INFINITY,
			gcTime: 30 * 60_000,
			refetchOnMount: false,
			refetchOnWindowFocus: false,
			placeholderData: (prev) =>
				prev ?? utils.operatorWallet.get.getData(undefined),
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
		if (!walletAuthEnabled || !sessionResolved) {
			return;
		}
		if (!hasSession) {
			void router.replace("/login");
		}
	}, [walletAuthEnabled, sessionResolved, hasSession, router]);

	useEffect(() => {
		if (!walletQueryEnabled) {
			return;
		}
		if (wallet) {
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
	}, [walletQueryEnabled, wallet, walletPending, runProvisioning]);

	if (!walletAuthEnabled) {
		return <>{children}</>;
	}

	if (wallet) {
		return <>{children}</>;
	}

	const showProvisioningScreen =
		gateState === "error" ||
		gateState === "provisioning" ||
		ensureBusy;

	if (showProvisioningScreen) {
		return (
			<OperatorProvisioningScreen
				busy={gateState === "provisioning" || ensureBusy}
				errorMessage={gateState === "error" ? errorMessage : null}
				supportReference={gateState === "error" ? supportReference : null}
				onRetry={() => void runProvisioning()}
			/>
		);
	}

	return <>{children}</>;
};