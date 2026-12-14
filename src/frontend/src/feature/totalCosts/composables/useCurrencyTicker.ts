import { onScopeDispose, ref, watch, type ComputedRef, type Ref } from "vue";

export function useCurrencyTicker(
  itemCount: Ref<number> | ComputedRef<number>,
  isPaused: Ref<boolean> | ComputedRef<boolean>,
  intervalMs = 3000,
) {
  const activeIndex = ref(0);
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let remainingMs = intervalMs;
  let startedAt: number | null = null;

  const clearTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleNext = (delayMs: number) => {
    clearTimer();
    startedAt = Date.now();
    timerId = setTimeout(() => {
      timerId = null;
      startedAt = null;
      if (itemCount.value <= 1 || isPaused.value) {
        return;
      }
      activeIndex.value = (activeIndex.value + 1) % itemCount.value;
      remainingMs = intervalMs;
      scheduleNext(intervalMs);
    }, delayMs);
  };

  watch(itemCount, (count) => {
    clearTimer();
    startedAt = null;
    remainingMs = intervalMs;

    if (count <= 1) {
      activeIndex.value = 0;
      return;
    }

    if (activeIndex.value >= count) {
      activeIndex.value = 0;
    }

    if (!isPaused.value) {
      scheduleNext(intervalMs);
    }
  });

  watch(
    isPaused,
    (paused) => {
      if (itemCount.value <= 1) {
        clearTimer();
        startedAt = null;
        remainingMs = intervalMs;
        return;
      }

      if (paused) {
        if (startedAt !== null) {
          const elapsed = Date.now() - startedAt;
          remainingMs = Math.max(0, remainingMs - elapsed);
          startedAt = null;
        }
        clearTimer();
      } else {
        scheduleNext(remainingMs);
      }
    },
    { immediate: true },
  );

  const resetCycle = () => {
    clearTimer();
    startedAt = null;
    remainingMs = intervalMs;
    if (itemCount.value > 1 && !isPaused.value) {
      scheduleNext(intervalMs);
    }
  };

  onScopeDispose(clearTimer);

  return { activeIndex, resetCycle };
}
