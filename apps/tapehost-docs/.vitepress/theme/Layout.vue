<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import NavAuthActions from "./NavAuthActions.vue";
import SidebarFooter from "./SidebarFooter.vue";

const Layout = DefaultTheme.Layout;
</script>

<template>
  <Layout>
    <template #sidebar-nav-after>
      <SidebarFooter />
    </template>
    <template #nav-bar-content-after>
      <NavAuthActions />
    </template>
  </Layout>
</template>
