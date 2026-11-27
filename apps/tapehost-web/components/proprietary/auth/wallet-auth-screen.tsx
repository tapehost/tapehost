import Link from "next/link";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { ConnectWalletLogin } from "./connect-wallet-login";

type Mode = "sign-in" | "register";

const copy: Record<
	Mode,
	{ title: string; subtitle: string; footer: string; otherHref: string; otherLabel: string }
> = {
	"sign-in": {
		title: "Sign in",
		subtitle: "Connect the wallet you use with Tapehost to continue.",
		footer: "New to Tapehost?",
		otherHref: "/register",
		otherLabel: "Create an account",
	},
	register: {
		title: "Create your account",
		subtitle: "Connect your wallet to register. No password required.",
		footer: "Already have an account?",
		otherHref: "/login",
		otherLabel: "Sign in",
	},
};

type Props = {
	mode: Mode;
};

export const WalletAuthScreen = ({ mode }: Props) => {
	const text = copy[mode];
	return (
		<div className="flex w-full flex-col gap-6">
			<div className="flex flex-col gap-2 text-center sm:text-left">
				<CardTitle className="text-2xl font-semibold tracking-tight">
					{text.title}
				</CardTitle>
				<CardDescription>{text.subtitle}</CardDescription>
			</div>
			<ConnectWalletLogin redirectPath="/home" />
			<p className="text-center text-sm text-muted-foreground">
				{text.footer}{" "}
				<Link
					href={text.otherHref}
					className="font-medium text-primary underline-offset-4 hover:underline"
				>
					{text.otherLabel}
				</Link>
			</p>
		</div>
	);
};