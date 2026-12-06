import DefaultTheme from "vitepress/theme";
import Layout from "./Layout.vue";
import MainnetOnly from "./MainnetOnly.vue";
import NetworkDetail from "./NetworkDetail.vue";
import TestnetOnly from "./TestnetOnly.vue";
import "./custom.css";

export default {
	extends: DefaultTheme,
	Layout,
	enhanceApp({ app }) {
		app.component("TestnetOnly", TestnetOnly);
		app.component("MainnetOnly", MainnetOnly);
		app.component("NetworkDetail", NetworkDetail);
	},
};