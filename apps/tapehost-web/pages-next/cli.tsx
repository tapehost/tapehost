import { useEffect } from "react";
import { TapehostLanding } from "@/components/marketing/tapehost-landing";

/** Public CLI install on landing; scrolls to the CLI block. */
export default function CliPage() {
	useEffect(() => {
		const id = requestAnimationFrame(() => {
			document.getElementById("cli")?.scrollIntoView({ behavior: "smooth" });
		});
		return () => cancelAnimationFrame(id);
	}, []);

	return <TapehostLanding />;
}