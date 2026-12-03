<script setup lang="ts">
import { useData } from "vitepress";
import VPSocialLink from "vitepress/dist/client/theme-default/components/VPSocialLink.vue";
import ThemeSwitch from "./ThemeSwitch.vue";

const githubUrl = "https://github.com/tapehost/tapehost";

const { site } = useData();

const showAppearance =
	typeof site.value.appearance === "boolean"
		? site.value.appearance
		: site.value.appearance !== "force-dark" &&
			site.value.appearance !== "force-auto";
</script>

<template>
	<div class="th-sidebar-footer">
		<VPSocialLink class="th-sidebar-github" icon="github" :link="githubUrl" />
		<ThemeSwitch v-if="showAppearance" />
	</div>
</template>