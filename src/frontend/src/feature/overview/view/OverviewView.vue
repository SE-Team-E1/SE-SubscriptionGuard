<script setup lang="ts">
import LimitAccordion from "@/feature/limits/components/LimitAccordion.vue";
import TotalCostAccordion from "@/feature/totalCosts/components/TotalCostAccordion.vue";
</script>

<template>
  <section class="overview-page" aria-label="Analyse-Übersicht">
    <v-expansion-panels multiple class="analysis-accordions">
      <TotalCostAccordion />
      <LimitAccordion />
    </v-expansion-panels>
  </section>
</template>

<style scoped>
.overview-page {
  padding: 16px var(--horizontal-screen-padding);
}

.analysis-accordions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.analysis-accordions :deep(.v-expansion-panel) {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px !important;
  overflow: hidden;
}

.analysis-accordions :deep(.v-expansion-panel::after) {
  display: none;
}
</style>
