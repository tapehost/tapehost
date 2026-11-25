import { useRouter } from "next/router";
import { useEffect } from "react";
import { RouteLoading } from "@/components/shared/route-loading";

/** App entry: wallet-first users land on Home with sign-in in the shell header. */
export default function RootRedirect() {
	const router = useRouter();

	useEffect(() => {
		router.replace("/home");
	}, [router]);

	return <RouteLoading label="Opening Savvie…" />;
}