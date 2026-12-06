import {
	computed,
	onMounted,
	ref,
	watch,
	type ComputedRef,
	type InjectionKey,
	type Ref,
} from "vue";
import {
	DOCS_NETWORK_DEFAULT,
	DOCS_NETWORK_STORAGE_KEY,
	docsNetworkDetails,
	parseDocsNetwork,
	type DocsNetwork,
	type DocsNetworkDetails,
} from "./docs-network";

const DocsNetworkKey: InjectionKey<{
	network: Ref<DocsNetwork>;
	details: ComputedRef<DocsNetworkDetails>;
	setNetwork: (value: DocsNetwork) => void;
}> = Symbol("tapehost-docs-network");

export { DocsNetworkKey };

export function useDocsNetwork() {
	const network = ref<DocsNetwork>(DOCS_NETWORK_DEFAULT);

	const details = computed(() => docsNetworkDetails(network.value));

	function setNetwork(value: DocsNetwork) {
		network.value = value;
	}

	onMounted(() => {
		try {
			network.value = parseDocsNetwork(
				localStorage.getItem(DOCS_NETWORK_STORAGE_KEY),
			);
		} catch {
			network.value = DOCS_NETWORK_DEFAULT;
		}
	});

	watch(
		network,
		(value) => {
			try {
				localStorage.setItem(DOCS_NETWORK_STORAGE_KEY, value);
			} catch {
				/* ignore */
			}
			if (typeof document !== "undefined") {
				document.documentElement.dataset.docsNetwork = value;
			}
		},
		{ immediate: true },
	);

	return { network, details, setNetwork };
}