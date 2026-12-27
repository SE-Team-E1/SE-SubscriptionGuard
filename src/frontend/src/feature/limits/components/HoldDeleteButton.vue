<script setup lang="ts">
import { mdiDeleteOutline } from "@mdi/js";
import { onUnmounted, ref } from "vue";

const HOLD_MS = 4000;

const props = defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ confirm: [] }>();

const progress = ref(0);
const holding = ref(false);
let frame = 0;
let startedAt = 0;

function stop(): void {
  holding.value = false;
  progress.value = 0;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function tick(now: number): void {
  const next = Math.min(1, (now - startedAt) / HOLD_MS);
  progress.value = next;
  if (next >= 1) {
    stop();
    emit("confirm");
    return;
  }
  frame = requestAnimationFrame(tick);
}

function start(event?: Event): void {
  if (props.disabled || holding.value) return;
  if (event instanceof KeyboardEvent && event.repeat) return;
  holding.value = true;
  startedAt = performance.now();
  frame = requestAnimationFrame(tick);
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled) return;
  const target = event.currentTarget;
  if (target instanceof HTMLElement && target.setPointerCapture) {
    target.setPointerCapture(event.pointerId);
  }
  start();
}

onUnmounted(stop);
</script>

<template>
  <button
    type="button"
    class="hold-delete"
    :class="{ 'hold-delete--holding': holding }"
    :style="{ '--hold-progress': String(progress) }"
    :disabled="disabled"
    aria-label="Limit löschen. Zum Löschen 4 Sekunden gedrückt halten."
    @pointerdown.prevent="onPointerDown"
    @pointerup="stop"
    @pointerleave="stop"
    @pointercancel="stop"
    @lostpointercapture="stop"
    @keydown.enter.prevent="start"
    @keyup.enter="stop"
    @keydown.space.prevent="start"
    @keyup.space="stop"
    @contextmenu.prevent
    @click.prevent
  >
    <span class="hold-delete__fill" aria-hidden="true" />
    <span class="hold-delete__ring" aria-hidden="true" />
    <v-icon class="hold-delete__icon" :icon="mdiDeleteOutline" />
  </button>
</template>

<style scoped>
.hold-delete {
  --hold-progress: 0;
  --hold-fill: #c62828;
  --hold-track: #838791;

  position: relative;
  display: inline-grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: rgb(var(--v-theme-on-surface));
  overflow: hidden;
  touch-action: none;
  user-select: none;
  cursor: pointer;
}

.hold-delete:disabled {
  opacity: 0.45;
  cursor: default;
}

.hold-delete__fill {
  position: absolute;
  inset-inline: 0;
  bottom: 0;
  height: calc(var(--hold-progress) * 100%);
  background: var(--hold-fill);
  pointer-events: none;
}

.hold-delete__ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 2px;
  background: conic-gradient(
    from -90deg,
    var(--hold-fill) calc(var(--hold-progress) * 360deg),
    var(--hold-track) 0
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  pointer-events: none;
}

.hold-delete__icon {
  position: relative;
  z-index: 1;
}

.hold-delete--holding {
  color: #fff;
}
</style>
