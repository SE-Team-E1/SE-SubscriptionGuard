import { effectScope, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useCurrencyTicker } from "./useCurrencyTicker";

describe("useCurrencyTicker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("does not advance when there are 0 or 1 items", async () => {
    const count = ref(1);
    const paused = ref(false);
    const scope = effectScope();

    const { activeIndex } = scope.run(() => useCurrencyTicker(count, paused, 1000))!;

    vi.advanceTimersByTime(5000);
    await nextTick();
    expect(activeIndex.value).toBe(0);

    count.value = 0;
    await nextTick();
    vi.advanceTimersByTime(5000);
    expect(activeIndex.value).toBe(0);

    scope.stop();
  });

  test("cycles through indices when multiple items exist and wraps around", () => {
    const count = ref(3);
    const paused = ref(false);
    const scope = effectScope();

    const { activeIndex } = scope.run(() => useCurrencyTicker(count, paused, 1000))!;

    expect(activeIndex.value).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(activeIndex.value).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(activeIndex.value).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(activeIndex.value).toBe(0);

    scope.stop();
  });

  test("pauses cycling while paused and resumes with the remaining time", async () => {
    const count = ref(2);
    const paused = ref(false);
    const scope = effectScope();

    const { activeIndex } = scope.run(() => useCurrencyTicker(count, paused, 1000))!;

    vi.advanceTimersByTime(600);
    expect(activeIndex.value).toBe(0);

    paused.value = true;
    await nextTick();
    vi.advanceTimersByTime(5000);
    expect(activeIndex.value).toBe(0);

    paused.value = false;
    await nextTick();
    vi.advanceTimersByTime(399);
    expect(activeIndex.value).toBe(0);
    vi.advanceTimersByTime(1);
    expect(activeIndex.value).toBe(1);

    scope.stop();
  });

  test("clears the interval when its scope is disposed", () => {
    const count = ref(2);
    const paused = ref(false);
    const scope = effectScope();

    const { activeIndex } = scope.run(() => useCurrencyTicker(count, paused, 1000))!;

    scope.stop();
    vi.advanceTimersByTime(5000);
    expect(activeIndex.value).toBe(0);
  });
});
