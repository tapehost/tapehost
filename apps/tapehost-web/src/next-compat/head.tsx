import { useEffect, type ReactElement, type ReactNode } from "react";

const collectTitle = (children: ReactNode): string | null => {
	if (typeof children === "string") return children;
	if (!children) return null;
	if (Array.isArray(children)) {
		for (const child of children) {
			const title = collectTitle(child);
			if (title) return title;
		}
		return null;
	}
	const element = children as ReactElement<{ children?: ReactNode }>;
	if (element.type === "title" && element.props.children) {
		const title = collectTitle(element.props.children);
		if (title) return title;
	}
	if (element.props?.children) {
		return collectTitle(element.props.children);
	}
	return null;
};

export default function Head({ children }: { children?: ReactNode }) {
	const title = collectTitle(children);

	useEffect(() => {
		if (title) {
			document.title = title;
		}
	}, [title]);

	return null;
}