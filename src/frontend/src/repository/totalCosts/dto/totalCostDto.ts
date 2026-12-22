export interface RestTotalCostAmountsDTO {
  monthly: string;
  yearly: string;
}

export interface RestTotalCostsDTO {
  totals: Record<string, RestTotalCostAmountsDTO>;
}
