import { computed, inject, onMounted, shallowRef } from "vue";
import type { LimitReadResult, LimitService } from "@/feature/limits/services/limitService";

export type LimitReader = Pick<LimitService, "listLimits" | "retryLimitCategories" | "deleteLimit">;

export type LimitUiState =
  | { status: "loading" }
  | { status: "error"; reason: "configuration" | "limits" }
  | { status: "ready"; limits: LimitReadResult[]; categoryStatus: "ready" | "loading" | "error"; deleteFailed: boolean };

function readyState(limits: LimitReadResult[], deleteFailed = false): LimitUiState {
  const failed = limits.some((limit) => "categoryError" in limit && limit.categoryError === "lookup-failed");
  return { status: "ready", limits, categoryStatus: failed ? "error" : "ready", deleteFailed };
}

export function useLimits() {
  const service = inject<LimitReader | null>("limitService", null);
  const state = shallowRef<LimitUiState>({ status: "loading" });
  const deletingId = shallowRef<string | null>(null);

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
      state.value = readyState(await service.retryLimitCategories(current.limits), current.deleteFailed);
    }
  };

  const dismissDeleteError = () => {
    const current = state.value;
    if (current.status === "ready" && current.deleteFailed) {
      state.value = { ...current, deleteFailed: false };
    }
  };

  const deleteLimit = async (id: string) => {
    const current = state.value;
    if (!service || current.status !== "ready" || deletingId.value) return;

    deletingId.value = id;
    state.value = { ...current, deleteFailed: false };
    try {
      await service.deleteLimit(id);
      const latest = state.value;
      if (latest.status === "ready") {
        state.value = readyState(latest.limits.filter((limit) => limit.id !== id), false);
      }
    } catch {
      const latest = state.value;
      if (latest.status === "ready") state.value = { ...latest, deleteFailed: true };
    } finally {
      deletingId.value = null;
    }
  };

  onMounted(load);
  return { items, mostUsed, reachedCount, state, deletingId, load, retryCategories, deleteLimit, dismissDeleteError };
}
