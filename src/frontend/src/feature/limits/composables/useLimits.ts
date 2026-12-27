import { computed, inject, onMounted, shallowRef } from "vue";
import type { LimitReadResult, LimitService } from "@/feature/limits/services/limitService";

export type LimitReader = Pick<LimitService, "listLimits" | "retryLimitCategories">;

export type LimitUiState =
  | { status: "loading" }
  | { status: "error"; reason: "configuration" | "limits" }
  | { status: "ready"; limits: LimitReadResult[]; categoryStatus: "ready" | "loading" | "error" };

function readyState(limits: LimitReadResult[]): LimitUiState {
  const failed = limits.some((limit) => "categoryError" in limit && limit.categoryError === "lookup-failed");
  return { status: "ready", limits, categoryStatus: failed ? "error" : "ready" };
}

export function useLimits() {
  const service = inject<LimitReader | null>("limitService", null);
  const state = shallowRef<LimitUiState>({ status: "loading" });

  const items = computed(() => {
    const current = state.value;
    if (current.status !== "ready") return [];
    return current.limits.map((limit) => ({
      limit,
      percent: (limit.usage.used / limit.quantity) * 100,
    }));
  });
  const reachedCount = computed(() => items.value.filter(({ percent }) => percent >= 100).length);
  const mostUsed = computed(() => items.value.reduce<(typeof items.value)[number] | undefined>(
    (max, item) => !max || item.percent > max.percent ? item : max, undefined,
  ));

  const load = async () => {
    if (!service) {
      state.value = { status: "error", reason: "configuration" };
      return;
    }

    state.value = { status: "loading" };
    try {
      state.value = readyState(await service.listLimits());
    } catch {
      state.value = { status: "error", reason: "limits" };
    }
  };

  const retryCategories = async () => {
    const current = state.value;
    if (service && current.status === "ready" && current.categoryStatus === "error") {
      state.value = { ...current, categoryStatus: "loading" };
      state.value = readyState(await service.retryLimitCategories(current.limits));
    }
  };

  onMounted(load);
  return { items, mostUsed, reachedCount, state, load, retryCategories };
}
