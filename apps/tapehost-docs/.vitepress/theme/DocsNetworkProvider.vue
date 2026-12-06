<script setup lang="ts">
import { provide } from "vue";
import { DocsNetworkKey, useDocsNetwork } from "./useDocsNetwork";

const state = useDocsNetwork();
provide(DocsNetworkKey, state);
</script>

<template>
	<slot />
</template>