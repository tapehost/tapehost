<script setup lang="ts">
import { computed, inject } from "vue";
import { DocsNetworkKey } from "./useDocsNetwork";

const props = defineProps<{
	testnet: string;
	mainnet: string;
}>();

const ctx = inject(DocsNetworkKey);

const text = computed(() =>
	ctx?.network.value === "mainnet" ? props.mainnet : props.testnet,
);
</script>

<template>
	<span class="th-network-detail">{{ text }}</span>
</template>