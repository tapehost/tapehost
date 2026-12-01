import { SIDEBAR_COOKIE_NAME } from "@/components/ui/sidebar";

export function readSidebarOpenFromCookie(): boolean {
	if (typeof document === "undefined") {
		return true;
	}
	const cookieValue = document.cookie
		.split("; ")
		.find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`))
		?.split("=")[1];
	return cookieValue === undefined ? true : cookieValue === "true";
}