import { Currency, TotalCostPeriodUnitEnum, type TotalCost } from "@/domain/domain";
import type { RestTotalCostsDTO } from "../dto/totalCostDto";

const KNOWN_CURRENCIES = new Set<string>(Object.values(Currency));
const NON_NEGATIVE_DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

function isCurrency(value: string): value is Currency {
  return KNOWN_CURRENCIES.has(value);
}

function mapAmount(currency: string, field: TotalCostPeriodUnitEnum, rawAmount: string): number {
  if (!NON_NEGATIVE_DECIMAL_PATTERN.test(rawAmount)) {
    throw new Error(`Invalid total cost amount for ${currency} ${field}: ${rawAmount}`);
  }

  const amount = Number(rawAmount);
  if (!Number.isFinite(amount)) {
    throw new Error(`Non-finite total cost amount for ${currency} ${field}: ${rawAmount}`);
  }

  return amount;
}

export function mapTotalCostsDTO(dto: RestTotalCostsDTO): TotalCost[] {
  const totals: TotalCost[] = [];

  for (const [currency, amounts] of Object.entries(dto.totals)) {
    if (!isCurrency(currency)) {
      throw new Error(`Unsupported currency in total costs: ${currency}`);
    }

    totals.push({
      currency,
      [TotalCostPeriodUnitEnum.MONTHLY]: mapAmount(currency, TotalCostPeriodUnitEnum.MONTHLY, amounts.monthly),
      [TotalCostPeriodUnitEnum.YEARLY]: mapAmount(currency, TotalCostPeriodUnitEnum.YEARLY, amounts.yearly),
    });
  }

  return totals;
}
