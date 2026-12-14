import { computed, inject, ref } from "vue";
import type { Price } from "@/domain/domain";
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
  const totals = ref<Price[]>([]);
  const isLoading = ref(false);
  const hasError = ref(false);
  const { service } = useTotalCostService();

  const nonZeroTotals = computed(() => totals.value.filter((price) => price.amount > 0));

  const loadTotalCosts = async () => {
    isLoading.value = true;
    hasError.value = false;
    try {
      totals.value = await service.execute();
    } catch {
      totals.value = [];
      hasError.value = true;
    } finally {
      isLoading.value = false;
    }
  };

  return {
    totals,
    nonZeroTotals,
    isLoading,
    hasError,
    loadTotalCosts,
  };
}
