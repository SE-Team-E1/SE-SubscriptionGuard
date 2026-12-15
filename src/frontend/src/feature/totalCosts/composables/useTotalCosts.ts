import { computed, inject, ref, type ComputedRef } from "vue";
import type { Price, TotalCost } from "@/domain/domain";
import { TotalCostService } from "@/feature/totalCosts/services/totalCostService";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories";

function useTotalCostService() {
  const totalCostRepo = inject<TotalCostRepository>("totalCostRepository");
  if (!totalCostRepo) {
    throw new Error("totalCostRepository is not provided");
  }
  return { service: new TotalCostService(totalCostRepo) };
}

export default function useTotalCosts() {
  const allTotals = ref<TotalCost[]>([]);
  const period = ref<"monthly" | "yearly">("monthly");
  const totals: ComputedRef<Price[]> = computed(() => allTotals.value.map((total) => ({
    currency: total.currency,
    amount: total[period.value],
  })) as Price[]);
  const isLoading = ref(false);
  const hasError = ref(false);
  const { service } = useTotalCostService();

  const nonZeroTotals = computed(() => totals.value.filter((price) => price.amount > 0));

  const loadTotalCosts = async () => {
    isLoading.value = true;
    hasError.value = false;
    try {
      allTotals.value = await service.execute();
    } catch {
      allTotals.value = [];
      hasError.value = true;
    } finally {
      isLoading.value = false;
    }
  };

  const setPeriod = (newPeriod: "monthly" | "yearly") => {
    period.value = newPeriod;
  };

  const iteratePeriod = () => {
    const periods: ("monthly" | "yearly")[] = ["monthly", "yearly"];
    const currentIndex = periods.indexOf(period.value) ?? 0;
    const nextIndex = (currentIndex + 1) % periods.length;
    period.value = periods[nextIndex] as "monthly" | "yearly";
  };

  const periodLabel = computed(() => {
    return period.value === "monthly" ? "monatliche" : "jährliche";
  });

  return {
    totals,
    nonZeroTotals,
    isLoading,
    hasError,
    period,
    periodLabel,
    loadTotalCosts,
    setPeriod,
    iteratePeriod,
  };
}
