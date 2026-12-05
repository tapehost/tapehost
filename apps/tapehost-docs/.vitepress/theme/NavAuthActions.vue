<script setup lang="ts">
import { TAPEHOST_WEB_ORIGIN } from "../tapehost-origins";

const dashboardUrl = TAPEHOST_WEB_ORIGIN;
</script>

<template>
	<div class="th-docs-auth-actions">
		<a class="th-docs-auth-login" :href="`${dashboardUrl}/login`">Log in</a>
		<a class="th-docs-auth-signup" :href="`${dashboardUrl}/register`">Sign up</a>
	</div>
</template>