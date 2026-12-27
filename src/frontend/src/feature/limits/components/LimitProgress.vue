<script setup lang="ts">
import { computed } from "vue";
import { formatPercent } from "./limitDisplay";

const props = defineProps<{ percent: number; inactive?: boolean }>();
const overshot = computed(() => props.percent > 100);
const fill = computed(() => overshot.value ? 100 / props.percent * 100 : Math.max(0, props.percent));
const stops = [
  { percent: 0, color: "#2e7d32" },
  { percent: 60, color: "#e5b921" },
  { percent: 85, color: "#ef8218" },
  { percent: 100, color: "#c62828" },
] as const;
const color = computed(() => {
  const [green, yellow, orange, red] = stops;
  const value = Math.max(0, Math.min(100, props.percent));
  const [from, to] = value <= yellow.percent ? [green, yellow] :
    value <= orange.percent ? [yellow, orange] : [orange, red];
  const weight = (value - from.percent) / (to.percent - from.percent) * 100;
  return `color-mix(in srgb, ${from.color}, ${to.color} ${weight}%)`;
});
</script>

<template>
  <div
    class="limit-progress"
    :class="{ 'limit-progress--overshot': overshot, 'limit-progress--inactive': inactive }"
    :style="{ '--limit-fill': `${fill}%`, '--limit-color': inactive ? '#9e9e9e' : color }"
    role="img"
    :aria-label="`Auslastung: ${formatPercent(percent)}`"
  >
    <span class="limit-progress__fill" />
    <span v-if="overshot" class="limit-progress__marker" aria-hidden="true" />
  </div>
</template>

<style scoped>
.limit-progress {
  --limit-track: #44474d;
  --limit-stripe: #777b83;

  position: relative;
  box-sizing: border-box;
  height: 10px;
  border: 1px solid #838791;
  border-radius: 999px;
  background-color: var(--limit-track);
}

.limit-progress--overshot {
  background-image: repeating-linear-gradient(
    135deg,
    var(--limit-track) 0 3px,
    var(--limit-stripe) 3px 6px
  );
}

.limit-progress__fill {
  display: block;
  width: var(--limit-fill);
  height: 100%;
  background: var(--limit-color);
  border-radius: inherit;
}

.limit-progress--overshot .limit-progress__fill {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
}

.limit-progress--inactive {
  opacity: 0.55;
}

.limit-progress__marker {
  position: absolute;
  inset-block: -3px;
  left: var(--limit-fill);
  width: 2px;
  border-radius: 1px;
  background: rgb(var(--v-theme-on-surface, 32, 33, 36));
  transform: translateX(-50%);
}
</style>
