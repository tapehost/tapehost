import { useTheme } from "next-themes";
import { useEffect } from "react";

/** Keeps appearance aligned with the OS; manual theme preference is not offered. */
export function ApplySystemTheme() {
	const { setTheme } = useTheme();

	useEffect(() => {
		setTheme("system");
	}, [setTheme]);

	return null;
}