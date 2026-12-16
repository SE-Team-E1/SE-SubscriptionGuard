import type { TotalCost } from "@/domain/domain";
import { mapTotalCostsDTO } from "@/repository/totalCosts/mapper/totalCostMapper";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories";

export class TotalCostService {
  constructor(private readonly totalCostRepository: TotalCostRepository) {}

  async execute(): Promise<TotalCost[]> {
    try {
      const dto = await this.totalCostRepository.getTotalCosts();
      return mapTotalCostsDTO(dto);
    } catch (error) {
      throw new Error("Could not load total costs", { cause: error });
    }
  }
}
