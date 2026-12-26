import type { Limit, LimitChanges, LimitSettings } from "@/domain/limitModel";
import type { CreateLimitDTO, RestLimitDTO, UpdateLimitDTO } from "../dto/limitDto";

export function mapLimitDTOtoDomain(dto: RestLimitDTO): Limit {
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
    categoryIds: dto.categoriesId === null ? null : [...dto.categoriesId],
    usage: { ...dto.usage },
  };
}

export function mapNewLimitToDTO(
  { unit, quantity, period, categoryIds }: LimitSettings,
  id: string,
  createdAt: Date,
): CreateLimitDTO {
  return {
    id,
    createdAt: createdAt.toISOString(),
    unit,
    quantity,
    period,
    categoriesId: categoryIds === null ? null : [...categoryIds],
  };
}

export function mapLimitChangesToDTO({ unit, quantity, period, categoryIds }: LimitChanges): UpdateLimitDTO {
  return {
    ...(unit !== undefined && { unit }),
    ...(quantity !== undefined && { quantity }),
    ...(period !== undefined && { period }),
    ...(categoryIds !== undefined && {
      categoriesId: categoryIds === null ? null : [...categoryIds],
    }),
  };
}
