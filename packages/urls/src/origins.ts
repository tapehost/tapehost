import origins from "../origins.json" with { type: "json" };

/** Canonical production origins (no trailing slashes). */
export const TAPEHOST_ORIGINS = {
	web: origins.web,
	api: origins.api,
	browser: origins.browser,
	docs: origins.docs,
} as const;

export const TAPEHOST_WEB_ORIGIN = TAPEHOST_ORIGINS.web;
export const TAPEHOST_API_ORIGIN = TAPEHOST_ORIGINS.api;
export const TAPEHOST_BROWSER_ORIGIN = TAPEHOST_ORIGINS.browser;
export const TAPEHOST_DOCS_ORIGIN = TAPEHOST_ORIGINS.docs;