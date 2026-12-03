<script setup lang="ts">
import { computed, inject } from "vue";
import { useData } from "vitepress";

const { isDark, theme } = useData();

const toggleAppearance = inject("toggle-appearance", () => {
	isDark.value = !isDark.value;
});

const title = computed(() =>
	isDark.value
		? theme.value.lightModeSwitchTitle || "Switch to light theme"
		: theme.value.darkModeSwitchTitle || "Switch to dark theme",
);
</script>

<template>
	<button
		type="button"
		class="th-theme-switch"
		role="switch"
		:aria-checked="isDark"
		:title="title"
		@click="toggleAppearance"
	>
		<span class="th-theme-switch-track" :class="{ dark: isDark }">
			<span class="th-theme-switch-thumb" aria-hidden="true" />
			<span class="th-theme-switch-icons" aria-hidden="true">
				<span class="vpi-sun th-theme-switch-sun" />
				<span class="vpi-moon th-theme-switch-moon" />
			</span>
		</span>
	</button>
</template>