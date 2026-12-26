import type { LimitChanges, LimitSettings, LimitSummary } from "@/domain/limitModel";
import type { CreateLimitDTO, RestLimitDTO, UpdateLimitDTO } from "../dto/limitDto";

export function mapLimitDTOtoSummary(dto: RestLimitDTO): LimitSummary {
  const createdAt = new Date(dto.createdAt);
  if (!Number.isFinite(createdAt.getTime())) {
    throw new Error("Invalid limit creation timestamp.");
  }
  return {
    id: dto.id,
    createdAt,
    unit: dto.unit,
    quantity: dto.quantity,
    period: dto.period,
    usage: { ...dto.usage },
  };
}

export function mapNewLimitToDTO(
  { unit, quantity, period, categories }: LimitSettings,
  id: string,
  createdAt: Date,
): CreateLimitDTO {
  return {
    id,
    createdAt: createdAt.toISOString(),
    unit,
    quantity,
    period,
    categoriesId: categories?.map(({ id }) => id.value) ?? null,
  };
}

export function mapLimitChangesToDTO({ unit, quantity, period, categories }: LimitChanges): UpdateLimitDTO {
  return {
    ...(unit !== undefined && { unit }),
    ...(quantity !== undefined && { quantity }),
    ...(period !== undefined && { period }),
    ...(categories !== undefined && {
      categoriesId: categories?.map(({ id }) => id.value) ?? null,
    }),
  };
}
