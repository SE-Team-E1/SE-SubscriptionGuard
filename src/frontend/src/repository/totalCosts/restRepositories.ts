import { authorizedFetch, type AccessTokenProvider } from "@/repository/authorizedFetch";
import type { RestTotalCostsDTO } from "./dto/totalCostDto";
import type { TotalCostRepository } from "./repositories";
import { parseRestTotalCostsDTO } from "./restDtoValidation";

export type { RestTotalCostsDTO } from "./dto/totalCostDto";

export class RestTotalCostRepository implements TotalCostRepository {
  constructor(private readonly getAccessToken: AccessTokenProvider) {}

  async getTotalCosts(): Promise<RestTotalCostsDTO> {
    try {
      const response = await authorizedFetch(this.getAccessToken, "/api/subscriptions/total-costs/");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const jsonResponse: unknown = await response.json();
      return parseRestTotalCostsDTO(jsonResponse);
    } catch (error) {
      throw new Error("Could not fetch total costs", { cause: error });
    }
  }
}
