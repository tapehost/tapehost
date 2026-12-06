<script setup lang="ts">
import { inject } from "vue";
import { DocsNetworkKey } from "./useDocsNetwork";

const ctx = inject(DocsNetworkKey);
</script>

<template>
	<div v-if="ctx?.network.value === 'mainnet'" class="th-network-only">
		<slot />
	</div>
</template>