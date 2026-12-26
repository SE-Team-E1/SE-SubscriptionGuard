import type { TotalCostPeriodUnit } from "@/domain/domain";
import type { LimitUnit } from "@/domain/limitModel";
import type { tags } from "typia";

export type { LimitUnit } from "@/domain/limitModel";

interface LimitSettingsDTO {
  unit: LimitUnit;
  quantity: number & tags.ExclusiveMinimum<0>;
  period: `${TotalCostPeriodUnit}`;
  categoriesId: (string[] & tags.MinItems<1>) | null;
}

export interface CreateLimitDTO extends LimitSettingsDTO {
  id: string;
  createdAt: string;
}

export type UpdateLimitDTO = Partial<LimitSettingsDTO>;

export interface RestLimitDTO extends CreateLimitDTO {
  usage: {
    used: number & tags.Minimum<0>;
    excludedByCategoryCount: number & tags.Type<"int32"> & tags.Minimum<0>;
    excludedByCurrencyCount: number & tags.Type<"int32"> & tags.Minimum<0>;
  };
}
