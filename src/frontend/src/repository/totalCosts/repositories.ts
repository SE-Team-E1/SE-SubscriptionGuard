import type { RestTotalCostsDTO } from "./dto/totalCostDto";

export interface TotalCostRepository {
  getTotalCosts(): Promise<RestTotalCostsDTO>;
}
