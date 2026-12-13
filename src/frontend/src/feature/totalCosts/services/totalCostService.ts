import type { Price } from "@/domain/domain";
import { mapTotalCostsDTOToPrices } from "@/repository/totalCosts/mapper/totalCostMapper";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories";

export class TotalCostService {
  constructor(private readonly totalCostRepository: TotalCostRepository) {}

  async execute(): Promise<Price[]> {
    try {
      const dto = await this.totalCostRepository.getTotalCosts();
      return mapTotalCostsDTOToPrices(dto);
    } catch (error) {
      throw new Error("Could not load total costs", { cause: error });
    }
  }
}
