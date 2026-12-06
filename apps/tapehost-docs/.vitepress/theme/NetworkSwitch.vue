<script setup lang="ts">
import { computed, inject } from "vue";
import { DocsNetworkKey } from "./useDocsNetwork";
import type { DocsNetwork } from "./docs-network";

const ctx = inject(DocsNetworkKey);
if (!ctx) {
	throw new Error("NetworkSwitch requires DocsNetworkProvider");
}

const isMainnet = computed(() => ctx.network.value === "mainnet");
const isTestnet = computed(() => ctx.network.value === "testnet");

function select(value: DocsNetwork) {
	ctx.setNetwork(value);
}
</script>

<template>
	<div class="th-network-switch" role="group" aria-label="Network">
		<button
			type="button"
			class="th-network-switch-option"
			:class="{ active: isMainnet }"
			:aria-pressed="isMainnet"
			@click="select('mainnet')"
		>
			Mainnet
		</button>
		<button
			type="button"
			class="th-network-switch-option"
			:class="{ active: isTestnet }"
			:aria-pressed="isTestnet"
			@click="select('testnet')"
		>
			Testnet
		</button>
	</div>
</template>