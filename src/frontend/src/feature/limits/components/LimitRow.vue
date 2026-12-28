<script setup lang="ts">
import { mdiClose, mdiContentSaveOutline, mdiHelpCircleOutline, mdiPencilOutline } from "@mdi/js";
import { computed } from "vue";
import type { Limit } from "@/domain/limitModel";
import type { Category } from "@/domain/subscriptionModel";
import type { LimitDraft, LimitDraftErrors } from "../composables/useLimitDraft";
import type { LimitReadResult } from "../services/limitService";
import HoldButton from "./HoldButton.vue";
import HoldDeleteButton from "./HoldDeleteButton.vue";
import LimitDraftFields from "./LimitDraftFields.vue";
import LimitProgress from "./LimitProgress.vue";
import { formatLimitPeriod, formatLimitUnit, formatPercent, formatQuantity } from "./limitDisplay";

const props = defineProps<{
  limit: LimitReadResult;
  percent: number;
  deleting?: boolean;
  editing?: boolean;
  editDisabled?: boolean;
  draft?: LimitDraft;
  availableCategories?: readonly Category[];
  selectedCategories?: readonly Category[];
  categoriesFailed?: boolean;
  saving?: boolean;
  canSave?: boolean;
  errors?: LimitDraftErrors;
  errorMessages?: readonly string[];
  showPeriod?: boolean;
  setUnit?: (unit: LimitDraft["unit"]) => void;
  setQuantity?: (quantity: string | null) => void;
  setPeriod?: (period: Limit["period"]) => void;
  setAllCategories?: (allCategories: boolean | null) => void;
  selectCategory?: (id: string | null) => void;
  removeCategory?: (id: string) => void;
}>();
const emit = defineEmits<{
  delete: [id: string];
  edit: [limit: LimitReadResult];
  cancel: [];
  save: [];
}>();
const categories = computed(() => {
  const { limit } = props;
  const resolved = "categoryError" in limit ? limit.resolvedCategories : limit.categories;
  if (resolved === null) return null;
  const chips = resolved.map(({ id, name, icon }) => ({
    id: id.value, name, icon: icon || mdiHelpCircleOutline,
  }));
  if ("categoryError" in limit) {
    chips.push(...limit.unresolvedCategoryIds.map((id) => ({
      id, name: "Unbekannte Kategorie", icon: mdiHelpCircleOutline,
    })));
  }
  return chips;
});
const canEdit = computed(() => !("categoryError" in props.limit) && !props.editDisabled);
</script>

<template>
  <v-expansion-panel :value="limit.id" class="limit-row" :class="{ 'limit-row--editing': editing }">
    <v-expansion-panel-title>
      <div class="limit-row__summary">
        <div class="limit-row__line">
          <strong>{{ formatLimitUnit(limit.unit) }}</strong>
          <span v-if="categories" class="limit-row__icons" :aria-label="categories.map(({ name }) => name).join(', ')">
            <span v-for="category in categories.slice(0, 3)" :key="category.id" class="limit-row__bubble" aria-hidden="true">
              <v-icon :icon="category.icon" size="small" />
            </span>
            <span v-if="categories.length > 3" class="limit-row__bubble" aria-hidden="true">+{{ categories.length - 3 }}</span>
          </span>
          <span class="limit-row__percent" :class="{ 'limit-row__percent--stale': editing }">
            {{ formatPercent(percent) }}
            <span v-if="percent >= 100"> · {{ percent > 100 ? "Überschritten" : "Erreicht" }}</span>
          </span>
        </div>
        <LimitProgress :percent="percent" :inactive="editing" />
      </div>
    </v-expansion-panel-title>
    <v-expansion-panel-text>
      <template v-if="editing && draft && errors && errorMessages && setUnit && setQuantity && setPeriod && setAllCategories && selectCategory && removeCategory">
        <div class="limit-row__edit">
          <LimitDraftFields
            :draft="draft"
            :available-categories="availableCategories ?? []"
            :selected-categories="selectedCategories ?? []"
            :categories-failed="Boolean(categoriesFailed)"
            :errors="errors"
            :error-messages="errorMessages"
            :show-period="Boolean(showPeriod)"
            :set-unit="setUnit"
            :set-quantity="setQuantity"
            :set-period="setPeriod"
            :set-all-categories="setAllCategories"
            :select-category="selectCategory"
            :remove-category="removeCategory"
          />
        </div>
      </template>
      <template v-else>
        <p class="mb-2">
          <template v-if="limit.unit !== 'COUNT'">{{ formatLimitPeriod(limit.period) }} · </template>
          {{ formatQuantity(limit.usage.used, limit.unit) }} / {{ formatQuantity(limit.quantity, limit.unit) }}
        </p>
        <div v-if="categories === null">Alle Kategorien</div>
        <div v-else class="limit-row__chips">
          <v-chip
            v-for="category in categories"
            :key="category.id"
            variant="outlined"
            size="small"
            :prepend-icon="category.icon"
          >{{ category.name }}</v-chip>
        </div>
        <p v-if="limit.unit === 'COUNT'" class="mt-2">Gezählt werden passende Abos, nicht einzelne Abbuchungen.</p>
        <p v-if="limit.usage.excludedByCurrencyCount > 0" class="mt-2">
          Abos in anderer Währung nicht berücksichtigt: {{ limit.usage.excludedByCurrencyCount }}
        </p>
        <p v-if="limit.usage.excludedByCategoryCount > 0" class="mt-2">
          Abos außerhalb der ausgewählten Kategorien: {{ limit.usage.excludedByCategoryCount }}
        </p>
      </template>
      <div class="limit-row__actions">
        <HoldButton
          v-if="editing"
          :icon="mdiClose"
          fill="#546e7a"
          :hold-ms="1000"
          label="Bearbeiten abbrechen. Zum Abbrechen 1 Sekunde gedrückt halten."
          :disabled="saving"
          @confirm="emit('cancel')"
        />
        <v-btn
          v-else
          variant="text"
          :icon="mdiPencilOutline"
          aria-label="Limit bearbeiten"
          :disabled="!canEdit"
          @click="emit('edit', limit)"
        />
        <HoldButton
          v-if="editing"
          :icon="mdiContentSaveOutline"
          fill="#2e7d32"
          :hold-ms="1000"
          label="Limit speichern. Zum Speichern 1 Sekunde gedrückt halten."
          :disabled="saving || canSave === false"
          @confirm="emit('save')"
        />
        <HoldDeleteButton v-else :disabled="deleting" @confirm="emit('delete', limit.id)" />
      </div>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>

<style scoped>
.limit-row__summary {
  display: grid;
  gap: 8px;
  min-width: 0;
  width: 100%;
  margin-inline-end: 12px;
}

.limit-row__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.limit-row__percent {
  margin-inline-start: auto;
}

.limit-row__percent--stale {
  color: rgba(var(--v-theme-on-surface), 0.45);
}

.limit-row__icons {
  display: inline-flex;
  isolation: isolate;
}

.limit-row__bubble {
  display: inline-grid;
  place-items: center;
  min-width: 26px;
  height: 26px;
  padding-inline: 3px;
  border: 2px solid rgb(var(--v-theme-surface));
  border-radius: 999px;
  background: rgb(var(--v-theme-surface-variant));
  color: rgb(var(--v-theme-on-surface-variant));
  font-size: 0.75rem;
  font-weight: 600;
}

.limit-row__bubble + .limit-row__bubble {
  margin-inline-start: -6px;
}

.limit-row__chips, .limit-row__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.limit-row__actions {
  margin-top: 12px;
}

.limit-row__edit {
  padding: 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.06);
}
</style>
