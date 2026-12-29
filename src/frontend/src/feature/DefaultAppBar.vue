<script setup lang="ts">
import {ref} from "vue";
import type {DefaultAppBarProps} from "@/feature/types.d";
import SideMenu from "@/feature/menu/components/SideMenu.vue";

const props = defineProps<DefaultAppBarProps>()

const isMenuOpen = ref(false)
</script>

<template>
  <v-app-bar
    :height="96"
    :extension-height="$slots.extension ? 110: 48"
    elevation="1"
  >
    <v-app-bar-title>{{props.title}}</v-app-bar-title>
    <template v-if="$slots.extension" #extension>
      <slot name="extension" />
    </template>
    <template v-if="!props.hideMenu" #append>
      <v-app-bar-nav-icon size="large" aria-label="Menü öffnen" @click="isMenuOpen = true" />
    </template>
  </v-app-bar>
  <SideMenu v-if="!props.hideMenu" v-model="isMenuOpen" />
</template>

<style scoped>
.v-app-bar-title {
  margin-inline-start: 0px;
  font-size: 2rem;
  font-weight: 600;
  line-height: 1.2;
  padding-block: 12px;
}

.v-app-bar-title :deep(.v-toolbar-title__placeholder) {
  white-space: normal;
  overflow: visible;
  text-overflow: unset;
  word-break: normal;
  overflow-wrap: break-word;
}

.v-app-bar {
  padding: 0px var(--horizontal-screen-padding);
}
</style>
