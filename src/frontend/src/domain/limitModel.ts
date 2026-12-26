import type { Currency, TotalCostPeriodUnit } from "./domain";

export type LimitUnit = "COUNT" | `${Currency}`;

export interface LimitSettings {
  unit: LimitUnit;
  quantity: number;
  period: `${TotalCostPeriodUnit}`;
  categoryIds: readonly string[] | null;
}

export type LimitChanges = Partial<LimitSettings>;

export interface LimitUsage {
  used: number;
  excludedByCategoryCount: number;
  excludedByCurrencyCount: number;
}

export interface Limit extends LimitSettings {
  id: string;
  createdAt: Date;
  usage: LimitUsage;
}

const MAX_QUANTITY = 99_999_999.99;

export function validateLimitSettings({ unit, quantity, categoryIds }: LimitChanges): void {
  if (quantity !== undefined) {
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
      throw new Error("Limit quantity must be greater than zero and at most 99,999,999.99.");
    }
    if (unit === "COUNT" && !Number.isInteger(quantity)) {
      throw new Error("Count limits require a whole number.");
    }
    if (Math.round(quantity * 100) / 100 !== quantity) {
      throw new Error("Limit quantity cannot have more than two decimal places.");
    }
  }
  if (categoryIds?.length === 0) {
    throw new Error("Select at least one category or choose all categories.");
  }
}
