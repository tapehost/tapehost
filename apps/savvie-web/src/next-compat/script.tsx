import { useEffect, type ScriptHTMLAttributes } from "react";

type ScriptProps = ScriptHTMLAttributes<HTMLScriptElement> & {
	strategy?: "afterInteractive" | "lazyOnload" | "beforeInteractive";
	src?: string;
};

export default function Script({
	src,
	strategy = "afterInteractive",
	...rest
}: ScriptProps) {
	useEffect(() => {
		if (!src) return;
		if (strategy === "beforeInteractive") return;
		const script = document.createElement("script");
		script.src = src;
		script.async = strategy !== "lazyOnload";
		for (const [key, value] of Object.entries(rest)) {
			if (key.startsWith("data-") && typeof value === "string") {
				script.setAttribute(key, value);
			}
		}
		document.body.appendChild(script);
		return () => {
			script.remove();
		};
	}, [src, strategy, rest]);

	return null;
}