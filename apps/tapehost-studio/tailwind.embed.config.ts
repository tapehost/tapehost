import type { Config } from "tailwindcss";
import themeConfig from "./tailwind.config";

const embedConfig: Config = {
	...themeConfig,
	important: ".tapehost-studio-embed",
};

export default embedConfig;