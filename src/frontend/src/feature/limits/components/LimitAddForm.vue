<script setup lang="ts">
import type { Limit } from "@/domain/limitModel";
import type { Category } from "@/domain/subscriptionModel";
import type { LimitDraft, LimitDraftErrors } from "../composables/useLimitDraft";
import LimitDraftFields from "./LimitDraftFields.vue";

defineProps<{
  draft: LimitDraft;
  availableCategories: readonly Category[];
  selectedCategories: readonly Category[];
  categoriesFailed: boolean;
  saving: boolean;
  canSave: boolean;
  errors: LimitDraftErrors;
  errorMessages: readonly string[];
  showPeriod: boolean;
  setUnit: (unit: LimitDraft["unit"]) => void;
  setQuantity: (quantity: string | null) => void;
  setPeriod: (period: Limit["period"]) => void;
  setAllCategories: (allCategories: boolean | null) => void;
  selectCategory: (id: string | null) => void;
  removeCategory: (id: string) => void;
  save: () => void;
}>();
</script>

<template>
  <form class="limit-add-form" @submit.prevent="save">
    <LimitDraftFields
      :draft="draft"
      :available-categories="availableCategories"
      :selected-categories="selectedCategories"
      :categories-failed="categoriesFailed"
      :errors="errors"
      :error-messages="errorMessages"
      :show-period="showPeriod"
      :set-unit="setUnit"
      :set-quantity="setQuantity"
      :set-period="setPeriod"
      :set-all-categories="setAllCategories"
      :select-category="selectCategory"
      :remove-category="removeCategory"
    />
    <v-btn type="submit" color="primary" variant="flat" :loading="saving" :disabled="!canSave" aria-label="Limit speichern">
      Speichern
    </v-btn>
  </form>
</template>

<style scoped>
.limit-add-form {
  display: grid;
  gap: 12px;
  margin-bottom: 12px;
  padding: 12px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}
</style>
