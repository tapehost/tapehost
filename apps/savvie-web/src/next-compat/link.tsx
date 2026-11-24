import {
	forwardRef,
	type AnchorHTMLAttributes,
	type ReactNode,
} from "react";
import {
	Link as RouterLink,
	type LinkProps as RouterLinkProps,
} from "react-router-dom";

type HrefObject = {
	pathname?: string;
	query?: Record<string, string | string[] | undefined>;
};

export type NextLinkProps = Omit<
	AnchorHTMLAttributes<HTMLAnchorElement>,
	keyof RouterLinkProps
> & {
	href: string | HrefObject;
	prefetch?: boolean;
	passHref?: boolean;
	shallow?: boolean;
	replace?: boolean;
	scroll?: boolean;
	children?: ReactNode;
};

const hrefToTo = (href: string | HrefObject): string => {
	if (typeof href === "string") return href;
	const pathname = href.pathname ?? "/";
	if (!href.query) return pathname;
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(href.query)) {
		if (value === undefined) continue;
		if (Array.isArray(value)) {
			for (const entry of value) params.append(key, entry);
		} else {
			params.set(key, value);
		}
	}
	const qs = params.toString();
	return qs ? `${pathname}?${qs}` : pathname;
};

const Link = forwardRef<HTMLAnchorElement, NextLinkProps>(function Link(
	{ href, replace, children, ...rest },
	ref,
) {
	return (
		<RouterLink to={hrefToTo(href)} replace={replace} ref={ref} {...rest}>
			{children}
		</RouterLink>
	);
});

export default Link;