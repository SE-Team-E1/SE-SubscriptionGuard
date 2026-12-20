<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { mdiRefresh } from "@mdi/js";
import { currencySymbols, TotalCostPeriodUnitEnum, type Price } from "@/domain/domain";
import useTotalCosts from "@/feature/totalCosts/composables/useTotalCosts";
import { useCurrencyTicker } from "@/feature/totalCosts/composables/useCurrencyTicker";

const props = withDefaults(
  defineProps<{
    rotationIntervalMs?: number;
  }>(),
  {
    rotationIntervalMs: 4000,
  },
);

const { totals, nonZeroTotals, isLoading, hasError, period, periodLabel, loadTotalCosts, setPeriod, iteratePeriod } = useTotalCosts();

const periodOptions = [
  { value: TotalCostPeriodUnitEnum.MONTHLY, label: "Monatlich" },
  { value: TotalCostPeriodUnitEnum.YEARLY, label: "Jährlich" },
] as const;

const isNonExpandable = computed(
  () => isLoading.value || hasError.value || totals.value.length <= 1,
);
const isExpanded = ref(false);
const isHovered = ref(false);
const isHeld = ref(false);
const isTickerPaused = computed(() => isExpanded.value || isHovered.value || isHeld.value);
const nonZeroCount = computed(() => nonZeroTotals.value.length);
const { activeIndex, resetCycle } = useCurrencyTicker(
  nonZeroCount,
  isTickerPaused,
  props.rotationIntervalMs,
);

const activeTotal = computed<Price | undefined>(() => nonZeroTotals.value[activeIndex.value]);

const numberFormatter = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPrice(price: Price): string {
  return `${numberFormatter.format(price.amount)} ${currencySymbols[price.currency] ?? ""}`;
}

function onGroupSelected(selection: { value: boolean }) {
  isExpanded.value = selection.value;
  if (selection.value) {
    isHovered.value = false;
    isHeld.value = false;
    resetCycle();
  }
}

onMounted(() => {
  void loadTotalCosts();
});
</script>

<template>
  <v-expansion-panel
    value="total-costs"
    class="analysis-accordion total-cost-accordion"
    :class="{ 'total-cost-accordion--non-expandable': isNonExpandable }"
    @group:selected="onGroupSelected"
  >
    <v-expansion-panel-title
      v-slot="{ expanded }"
      :readonly="isNonExpandable"
      :hide-actions="isNonExpandable"
    >
      <div class="total-cost-header">
        <v-btn
          variant="plain"
          :ripple="false"
          class="total-cost-title-button"
          :aria-label="`Zeitraum wechseln, aktuell ${periodLabel} Gesamtkosten`"
          @click.stop="iteratePeriod"
        >
          <span class="total-cost-title-button-label">{{ periodLabel }}</span>
          <span class="total-cost-title">Gesamtkosten</span>
        </v-btn>

        <div v-if="!expanded" class="total-cost-summary">
          <v-progress-circular
            v-if="isLoading"
            indeterminate
            size="18"
            width="2"
            color="primary"
            aria-label="Gesamtkosten werden geladen"
          />

          <div v-else-if="hasError" class="total-cost-error-group">
            <span class="total-cost-error" role="alert">
              Kosten konnten nicht abgerufen werden
            </span>
            <v-btn
              :icon="mdiRefresh"
              variant="text"
              density="comfortable"
              size="small"
              color="error"
              class="total-cost-retry-btn"
              aria-label="Erneut versuchen"
              @click.stop="loadTotalCosts"
            />
          </div>

          <span v-else-if="nonZeroTotals.length === 0" class="total-cost-empty">
            Aktuell keine Kosten
          </span>

          <span v-else-if="nonZeroTotals.length === 1" class="total-cost-pill total-cost-single">
            <span class="total-cost-amount">
              {{ formatPrice(nonZeroTotals[0]!) }}
            </span>
          </span>

          <div
            v-else-if="activeTotal"
            class="total-cost-ticker-group"
            @mouseenter="isHovered = true"
            @mouseleave="isHovered = false"
            @touchstart.passive="isHeld = true"
            @touchend="isHeld = false"
            @touchcancel="isHeld = false"
          >
            <span
              class="total-cost-pill total-cost-ticker"
              :class="{ 'total-cost-ticker--paused': isTickerPaused }"
              :style="{ '--ticker-duration': `${props.rotationIntervalMs}ms` }"
            >
              <span
                :key="`progress-${activeTotal.currency}`"
                class="total-cost-ticker-progress"
                aria-hidden="true"
              />
              <span
                v-for="item in nonZeroTotals"
                :key="`sizer-${item.currency}`"
                class="total-cost-sizer"
                aria-hidden="true"
              >
                {{ formatPrice(item) }}
              </span>
              <Transition name="cost-slide" mode="out-in">
                <span :key="activeTotal.currency" class="total-cost-amount total-cost-ticker-active">
                  {{ formatPrice(activeTotal) }}
                </span>
              </Transition>
            </span>

            <span class="total-cost-dots" aria-hidden="true">
              <span
                v-for="(item, index) in nonZeroTotals"
                :key="`dot-${item.currency}`"
                class="total-cost-dot"
                :class="{ 'total-cost-dot--active': index === activeIndex }"
              />
            </span>
          </div>
        </div>
      </div>
    </v-expansion-panel-title>

    <v-expansion-panel-text>
      <div class="total-cost-period-bar" role="group" aria-label="Zeitraum">
        <button
          v-for="option in periodOptions"
          :key="option.value"
          type="button"
          class="total-cost-period-btn"
          :class="{ 'total-cost-period-btn--active': period === option.value }"
          :aria-pressed="period === option.value"
          @click="setPeriod(option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <v-list density="compact" class="total-cost-breakdown pa-0">
        <v-list-item
          v-for="item in totals"
          :key="item.currency"
          class="px-0"
        >
          <v-list-item-title>{{ item.currency }}</v-list-item-title>
          <template #append>
            <span class="total-cost-amount">{{ formatPrice(item) }}</span>
          </template>
        </v-list-item>
      </v-list>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>

<style scoped>
.total-cost-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding-inline-end: 8px;
}

.total-cost-title-button {
  height: auto;
  min-width: 0;
  margin-inline-start: -8px;
  padding: 2px 8px;
  border-radius: 8px;
  opacity: 1;
  color: rgb(var(--v-theme-on-surface));
  text-transform: none;
  letter-spacing: normal;
}

.total-cost-title-button :deep(.v-btn__content) {
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  white-space: normal;
  line-height: 1.15;
  opacity: 1;
}

.total-cost-title-button :deep(.v-btn__overlay) {
  background-color: rgb(var(--v-theme-on-surface));
  opacity: 0;
}

.total-cost-title-button:hover :deep(.v-btn__overlay),
.total-cost-title-button:focus-visible :deep(.v-btn__overlay) {
  opacity: 0.06;
}

.total-cost-title-button-label {
  font-size: 0.72rem;
  font-weight: 500;
  line-height: 1.1;
  color: rgba(var(--v-theme-on-surface), 0.55);
  text-decoration: underline dotted;
  text-underline-offset: 2px;
}

.total-cost-title {
  font-weight: 600;
  font-size: 1rem;
  line-height: 1.2;
  color: rgb(var(--v-theme-on-surface));
}

.total-cost-period-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.total-cost-period-btn {
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.2;
  color: rgb(var(--v-theme-on-surface));
  background-color: rgba(var(--v-theme-primary), 0.08);
  border-radius: 8px;
  min-height: 1.8em;
  padding: 4px 12px;
}

.total-cost-period-btn:hover {
  background-color: rgba(var(--v-theme-primary), 0.14);
}

.total-cost-period-btn--active {
  background-color: rgba(var(--v-theme-primary), 0.18);
  color: rgb(var(--v-theme-primary));
}

.total-cost-summary {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  text-align: right;
}

.total-cost-amount {
  position: relative;
  z-index: 1;
  font-weight: 600;
  white-space: nowrap;
}

.total-cost-empty {
  color: rgba(var(--v-theme-on-surface), 0.65);
  font-size: 0.9rem;
}

.total-cost-accordion--non-expandable :deep(.v-expansion-panel-title) {
  cursor: default;
}

.total-cost-accordion--non-expandable .total-cost-header {
  padding-inline-end: 0;
}

.total-cost-error-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.total-cost-error {
  color: rgb(var(--v-theme-error));
  font-size: 0.85rem;
}

.total-cost-retry-btn {
  cursor: pointer;
}

.total-cost-pill {
  position: relative;
  display: inline-grid;
  align-items: center;
  justify-items: center;
  overflow: hidden;
  min-height: 1.8em;
  padding: 4px 12px;
  border-radius: 8px;
  background-color: rgba(var(--v-theme-primary), 0.08);
}

.total-cost-single {
  margin-inline: 6px;
}

.total-cost-ticker-group {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  margin-inline: 6px;
}

.total-cost-sizer {
  grid-area: 1 / 1;
  visibility: hidden;
  pointer-events: none;
  font-weight: 600;
  white-space: nowrap;
}

.total-cost-ticker-active {
  grid-area: 1 / 1;
}

.total-cost-ticker-progress {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-color: rgba(var(--v-theme-primary), 0.14);
  transform-origin: left center;
  animation: ticker-progress var(--ticker-duration, 3000ms) linear forwards;
}

.total-cost-ticker--paused .total-cost-ticker-progress {
  animation-play-state: paused;
}

.total-cost-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.total-cost-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: rgba(var(--v-theme-on-surface), 0.25);
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.total-cost-dot--active {
  background-color: rgb(var(--v-theme-primary));
  transform: scale(1.25);
}

@keyframes ticker-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.total-cost-body-state {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cost-slide-enter-active,
.cost-slide-leave-active {
  transition: transform 0.35s ease, opacity 0.35s ease;
}

.cost-slide-enter-from {
  transform: translateY(100%);
  opacity: 0;
}

.cost-slide-leave-to {
  transform: translateY(-100%);
  opacity: 0;
}
</style>
