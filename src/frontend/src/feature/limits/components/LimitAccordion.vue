<script setup lang="ts">
import { mdiClose, mdiPlus, mdiRefresh } from "@mdi/js";
import { useLimitDraft } from "../composables/useLimitDraft";
import { useLimits } from "../composables/useLimits";
import LimitAddForm from "./LimitAddForm.vue";
import LimitNotice from "./LimitNotice.vue";
import LimitProgress from "./LimitProgress.vue";
import LimitRow from "./LimitRow.vue";
import { formatPercent } from "./limitDisplay";

const {
  items, mostUsed, reachedCount, state, deletingId,
  load, retryCategories, deleteLimit, dismissDeleteError, createLimit, updateLimit, listCategories,
} = useLimits();
const {
  adding, editingId, draft, availableCategories, selectedCategories, categoriesFailed, saving, errors, errorMessages, showPeriod, canSave,
  setUnit, setQuantity, setPeriod, setAllCategories, selectCategory, removeCategory, open, openEdit, close, save,
} = useLimitDraft(createLimit, updateLimit, listCategories);
</script>

<template>
  <v-expansion-panel value="limits">
    <div v-if="state.status === 'error'" class="limits-error">
      <span role="alert">{{ state.reason === "configuration" ? "Limit-Übersicht nicht verfügbar." : "Limits konnten nicht geladen werden." }}</span>
      <v-btn
        v-if="state.reason === 'limits'"
        :icon="mdiRefresh"
        variant="text"
        density="comfortable"
        size="small"
        color="error"
        aria-label="Erneut versuchen"
        @click="load"
      />
    </div>
    <v-expansion-panel-title v-else v-slot="{ expanded }">
      <div class="limits-summary">
        <strong v-if="expanded">Abo-Limits</strong>
        <template v-else-if="state.status === 'ready' && mostUsed">
          <strong>{{ reachedCount }} {{ reachedCount === 1 ? "Limit" : "Limits" }} erreicht</strong>
          <div class="limits-summary__usage">
            <span>Höchste Auslastung</span>
            <span>{{ formatPercent(mostUsed.percent) }}</span>
          </div>
          <LimitProgress :percent="mostUsed.percent" />
        </template>
        <span v-else-if="state.status === 'loading'">Limits werden geladen …</span>
        <span v-else>Noch keine Limits vorhanden.</span>
      </div>
    </v-expansion-panel-title>
    <v-expansion-panel-text v-if="state.status !== 'error'">
      <div class="limits-toolbar">
        <v-btn
          class="limits-add"
          variant="outlined"
          :aria-label="adding ? 'Limit hinzufügen abbrechen' : 'Limit hinzufügen'"
          :disabled="state.status !== 'ready' || saving || Boolean(editingId)"
          @click="adding ? close() : open()"
        >
          <v-icon :icon="adding ? mdiClose : mdiPlus" size="small" />
        </v-btn>
      </div>
      <LimitAddForm
        v-if="adding"
        :draft="draft"
        :available-categories="availableCategories"
        :selected-categories="selectedCategories"
        :categories-failed="categoriesFailed"
        :saving="saving"
        :can-save="canSave"
        :errors="errors"
        :error-messages="errorMessages"
        :show-period="showPeriod"
        :set-unit="setUnit"
        :set-quantity="setQuantity"
        :set-period="setPeriod"
        :set-all-categories="setAllCategories"
        :select-category="selectCategory"
        :remove-category="removeCategory"
        :save="save"
      />
      <p v-if="state.status === 'loading'" role="status">Limits werden geladen …</p>
      <p v-else-if="items.length === 0">Noch keine Limits vorhanden.</p>
      <template v-else>
        <p v-if="state.categoryStatus === 'error'" role="status" class="mb-2">
          Kategorien konnten nicht geladen werden.
          <v-btn variant="text" size="small" @click="retryCategories">Erneut versuchen</v-btn>
        </p>
        <p v-else-if="state.categoryStatus === 'loading'" role="status" class="mb-2">
          Kategorien werden geladen …
        </p>
        <LimitNotice
          v-if="state.deleteFailed"
          message="Limit konnte nicht gelöscht werden."
          @dismiss="dismissDeleteError"
        />
        <v-expansion-panels multiple class="limit-items">
          <LimitRow
            v-for="item in items"
            :key="item.limit.id"
            v-bind="item"
            :deleting="deletingId === item.limit.id"
            :editing="editingId === item.limit.id"
            :edit-disabled="adding || Boolean(editingId && editingId !== item.limit.id)"
            :draft="draft"
            :available-categories="availableCategories"
            :selected-categories="selectedCategories"
            :categories-failed="categoriesFailed"
            :saving="saving"
            :can-save="canSave"
            :errors="errors"
            :error-messages="errorMessages"
            :show-period="showPeriod"
            :set-unit="setUnit"
            :set-quantity="setQuantity"
            :set-period="setPeriod"
            :set-all-categories="setAllCategories"
            :select-category="selectCategory"
            :remove-category="removeCategory"
            @delete="deleteLimit"
            @edit="openEdit"
            @cancel="close"
            @save="save"
          />
        </v-expansion-panels>
      </template>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>

<style scoped>
.limits-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  padding: 8px 24px;
  color: rgb(var(--v-theme-error));
}

.limits-summary {
  display: grid;
  gap: 6px;
  width: 100%;
  margin-inline-end: 12px;
}

.limits-summary__usage {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
}

.limit-items {
  gap: 8px;
}

.limits-toolbar {
  margin-bottom: 12px;
}

.limits-add {
  border-radius: 12px;
}
</style>
