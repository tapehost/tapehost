export {
	TAPEHOST_ORIGINS,
	TAPEHOST_API_ORIGIN,
	TAPEHOST_BROWSER_ORIGIN,
	TAPEHOST_DOCS_ORIGIN,
	TAPEHOST_WEB_ORIGIN,
} from "./origins";
export {
	cliInstallCurl,
	trimOrigin,
	webAsset,
	webUrl,
} from "./helpers";
export {
	resolvePublicApiOrigin,
	resolvePublicWebOrigin,
	resolveTapeLinkBase,
	type EnvLike,
} from "./resolve";