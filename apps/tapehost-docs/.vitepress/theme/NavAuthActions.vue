<script setup lang="ts">
const dashboardUrl = "https://testnet.tapehost.com";
</script>

<template>
	<div class="th-docs-auth-actions">
		<a class="th-docs-auth-login" :href="`${dashboardUrl}/login`">Log in</a>
		<a class="th-docs-auth-signup" :href="`${dashboardUrl}/register`">Sign up</a>
	</div>
</template>