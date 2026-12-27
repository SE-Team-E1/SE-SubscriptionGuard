<script setup lang="ts">
import { mdiPlus, mdiRefresh } from "@mdi/js";
import { useLimits } from "../composables/useLimits";
import LimitNotice from "./LimitNotice.vue";
import LimitProgress from "./LimitProgress.vue";
import LimitRow from "./LimitRow.vue";
import { formatPercent } from "./limitDisplay";

const { items, mostUsed, reachedCount, state, deletingId, load, retryCategories, deleteLimit, dismissDeleteError } = useLimits();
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
      <v-btn class="mb-3 limits-add" variant="outlined" aria-label="Limit hinzufügen" disabled>
        <v-icon :icon="mdiPlus" size="small" />
      </v-btn>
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
            @delete="deleteLimit"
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

.limits-add {
  border-radius: 12px;
}
</style>
