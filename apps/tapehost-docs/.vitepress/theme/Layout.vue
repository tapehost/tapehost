<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import DocsNetworkProvider from "./DocsNetworkProvider.vue";
import NavAuthActions from "./NavAuthActions.vue";
import NetworkSwitch from "./NetworkSwitch.vue";
import SidebarFooter from "./SidebarFooter.vue";

const Layout = DefaultTheme.Layout;
</script>

<template>
  <DocsNetworkProvider>
    <Layout>
      <template #sidebar-nav-after>
        <SidebarFooter />
      </template>
      <template #nav-bar-content-after>
        <div class="th-docs-nav-actions">
          <NetworkSwitch />
          <NavAuthActions />
        </div>
      </template>
    </Layout>
  </DocsNetworkProvider>
</template>
