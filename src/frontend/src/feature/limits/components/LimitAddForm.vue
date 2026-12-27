<script setup lang="ts">
import { mdiTagOutline } from "@mdi/js";
import type { Limit } from "@/domain/limitModel";
import type { Category } from "@/domain/subscriptionModel";
import { limitPeriods, limitUnits, type LimitDraft, type LimitDraftErrors } from "../composables/useLimitDraft";
import { formatLimitPeriod, formatLimitUnit } from "./limitDisplay";

defineProps<{
  draft: LimitDraft;
  availableCategories: readonly Category[];
  selectedCategories: readonly Category[];
  categoriesFailed: boolean;
  saving: boolean;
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
    <v-select
      :model-value="draft.unit"
      :items="limitUnits.map((unit) => ({ title: formatLimitUnit(unit), value: unit }))"
      label="Einheit"
      variant="outlined"
      density="comfortable"
      hide-details="auto"
      @update:model-value="setUnit"
    />
    <v-text-field
      :model-value="draft.quantity"
      label="Menge"
      type="text"
      inputmode="decimal"
      variant="outlined"
      density="comfortable"
      hide-details="auto"
      :error="Boolean(errors.quantity)"
      @update:model-value="setQuantity"
    />
    <v-select
      v-if="showPeriod"
      :model-value="draft.period"
      :items="limitPeriods.map((period) => ({ title: formatLimitPeriod(period), value: period }))"
      label="Zeitraum"
      variant="outlined"
      density="comfortable"
      hide-details="auto"
      @update:model-value="setPeriod"
    />
    <v-card
      variant="outlined"
      rounded="lg"
      class="limit-add-form__categories pa-3"
      :class="{ 'limit-add-form__categories--error': Boolean(errors.categories) }"
    >
      <v-switch
        :model-value="draft.allCategories"
        label="Alle und alle zukünftigen"
        color="primary"
        hide-details
        density="comfortable"
        @update:model-value="setAllCategories"
      />
      <p v-if="categoriesFailed" role="status">Kategorien konnten nicht geladen werden.</p>
      <div
        v-else
        class="limit-add-form__picker"
        :class="{ 'limit-add-form__picker--disabled': draft.allCategories }"
      >
        <div class="d-flex align-center ga-2">
          <v-icon :icon="mdiTagOutline" size="small" class="flex-shrink-0 opacity-70" />
          <v-select
            :model-value="null"
            :items="availableCategories.map((category) => ({
              title: category.name,
              value: category.id.value,
              icon: category.icon,
            }))"
            item-title="title"
            item-value="value"
            label="Kategorie wählen"
            density="compact"
            variant="outlined"
            hide-details
            class="flex-grow-1"
            :disabled="draft.allCategories"
            :error="Boolean(errors.categories)"
            @update:model-value="selectCategory"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item v-bind="itemProps">
                <template #prepend>
                  <v-icon v-if="item.icon" :icon="item.icon" size="small" />
                </template>
              </v-list-item>
            </template>
          </v-select>
        </div>
        <div v-if="selectedCategories.length" class="d-flex flex-wrap ga-2 mt-3">
          <v-chip
            v-for="category in selectedCategories"
            :key="category.id.value"
            closable
            size="small"
            variant="outlined"
            :prepend-icon="category.icon || undefined"
            :disabled="draft.allCategories"
            @click:close="removeCategory(category.id.value)"
          >
            {{ category.name }}
          </v-chip>
        </div>
      </div>
    </v-card>
    <v-alert
      v-if="errorMessages.length"
      type="error"
      variant="tonal"
      density="comfortable"
      role="alert"
    >
      <p v-for="message in errorMessages" :key="message" class="mb-0">{{ message }}</p>
    </v-alert>
    <v-btn type="submit" color="primary" variant="flat" :loading="saving" aria-label="Limit speichern">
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

.limit-add-form__picker--disabled {
  opacity: 0.55;
  pointer-events: none;
}

.limit-add-form__categories--error {
  border-color: rgb(var(--v-theme-error));
  background-color: rgba(var(--v-theme-error), 0.08);
}
</style>
