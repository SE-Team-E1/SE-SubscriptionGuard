<script setup lang="ts">
import { mdiInformationOutline } from "@mdi/js";
import { onMounted, onUnmounted } from "vue";

const VISIBLE_MS = 4000;

defineProps<{ message: string }>();
const emit = defineEmits<{ dismiss: [] }>();

let timer = 0;

onMounted(() => {
  timer = window.setTimeout(() => emit("dismiss"), VISIBLE_MS);
});

onUnmounted(() => {
  window.clearTimeout(timer);
});
</script>

<template>
  <div class="limit-notice" role="alert">
    <span class="limit-notice__progress" aria-hidden="true" />
    <v-icon class="limit-notice__icon" :icon="mdiInformationOutline" />
    <span class="limit-notice__text">{{ message }}</span>
  </div>
</template>

<style scoped>
.limit-notice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  margin-bottom: 8px;
  padding: 12px 16px;
  overflow: hidden;
  border-radius: 12px;
  background-color: rgba(var(--v-theme-primary), 0.08);
  color: rgb(var(--v-theme-on-surface));
}

.limit-notice__progress {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  width: 100%;
  background-color: rgba(var(--v-theme-primary), 0.14);
  animation: limit-notice-progress 4s linear forwards;
  pointer-events: none;
}

.limit-notice__icon,
.limit-notice__text {
  position: relative;
  z-index: 1;
}

@keyframes limit-notice-progress {
  from { width: 100%; }
  to { width: 0%; }
}
</style>
