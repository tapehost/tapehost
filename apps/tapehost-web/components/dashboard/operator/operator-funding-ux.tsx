import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { api } from "@/utils/api";
import {
	dismissOperatorFundingModalForSession,
	isOperatorFundingModalDismissedForSession,
	markOperatorFundingSignInPromptShownForSession,
	wasOperatorFundingSignInPromptShownForSession,
} from "@/lib/operator-wallet/funding-modal-session";
import { OperatorFundingBanner } from "./operator-funding-banner";
import { OperatorFundingModal } from "./operator-funding-modal";

type OperatorFundingContextValue = {
	balance: ReturnType<typeof api.operatorWallet.balance.useQuery>["data"];
	onRefreshBalance: () => Promise<void>;
	refreshing: boolean;
	modalOpen: boolean;
	setModalOpen: (open: boolean) => void;
	onRemindLater: () => void;
};

const OperatorFundingContext =
	createContext<OperatorFundingContextValue | null>(null);

function useOperatorFundingContext() {
	const ctx = useContext(OperatorFundingContext);
	if (!ctx) {
		throw new Error(
			"Operator funding UI must be used within OperatorFundingProvider",
		);
	}
	return ctx;
}

/** Queries + modal state for operator funding UX (banner lives in dashboard shell). */
export const OperatorFundingProvider = ({ children }: { children: ReactNode }) => {
	const { data: wallet } = api.operatorWallet.get.useQuery(undefined, {
		staleTime: 60_000,
	});

	const {
		data: balance,
		refetch,
		isFetching,
	} = api.operatorWallet.balance.useQuery(undefined, {
		enabled: !!wallet,
		staleTime: 15_000,
		refetchOnWindowFocus: true,
	});

	const [modalOpen, setModalOpen] = useState(false);
	const signInPromptAttemptedRef = useRef(false);

	useEffect(() => {
		if (signInPromptAttemptedRef.current) {
			return;
		}
		if (!balance || balance.status !== "ok" || balance.isLowBalance !== true) {
			return;
		}
		if (isOperatorFundingModalDismissedForSession()) {
			signInPromptAttemptedRef.current = true;
			return;
		}
		if (wasOperatorFundingSignInPromptShownForSession()) {
			signInPromptAttemptedRef.current = true;
			return;
		}
		signInPromptAttemptedRef.current = true;
		markOperatorFundingSignInPromptShownForSession();
		setModalOpen(true);
	}, [balance]);

	const onRemindLater = useCallback(() => {
		dismissOperatorFundingModalForSession();
		setModalOpen(false);
	}, []);

	const onRefreshBalance = useCallback(async () => {
		const result = await refetch();
		if (
			result.data?.status === "ok" &&
			result.data.isLowBalance === false
		) {
			setModalOpen(false);
		}
	}, [refetch]);

	const handleModalOpenChange = useCallback((open: boolean) => {
		setModalOpen(open);
		if (!open) {
			markOperatorFundingSignInPromptShownForSession();
		}
	}, []);

	return (
		<OperatorFundingContext.Provider
			value={{
				balance,
				onRefreshBalance,
				refreshing: isFetching,
				modalOpen,
				setModalOpen: handleModalOpenChange,
				onRemindLater,
			}}
		>
			{children}
		</OperatorFundingContext.Provider>
	);
};

/** Renders inside `SidebarInset` so the fixed sidebar does not cover the banner. */
export const OperatorFundingBannerBar = () => {
	const { balance, onRefreshBalance, refreshing } = useOperatorFundingContext();
	if (!balance) {
		return null;
	}
	return (
		<OperatorFundingBanner
			snapshot={balance}
			onRefresh={() => void onRefreshBalance()}
			refreshing={refreshing}
		/>
	);
};

export const OperatorFundingModalHost = () => {
	const {
		balance,
		modalOpen,
		setModalOpen,
		onRemindLater,
		onRefreshBalance,
		refreshing,
	} = useOperatorFundingContext();
	if (!balance) {
		return null;
	}
	return (
		<OperatorFundingModal
			open={modalOpen}
			onOpenChange={setModalOpen}
			snapshot={balance}
			onRemindLater={onRemindLater}
			onRefreshBalance={onRefreshBalance}
			refreshing={refreshing}
		/>
	);
};

/** @deprecated Use OperatorFundingProvider + banner/modal slots */
export const OperatorFundingUx = OperatorFundingProvider;