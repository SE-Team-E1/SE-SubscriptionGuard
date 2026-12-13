import { Currency, type Price } from "@/domain/domain";
import type { RestTotalCostsDTO } from "../dto/totalCostDto";

const KNOWN_CURRENCIES = new Set<string>(Object.values(Currency));
const NON_NEGATIVE_DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

function isCurrency(value: string): value is Currency {
  return KNOWN_CURRENCIES.has(value);
}

function mapCostDtoToPrice(currency: string, rawAmount: string): Price {
  if (!isCurrency(currency)) {
    throw new Error(`Unsupported currency in total costs: ${currency}`);
  }
  if (!NON_NEGATIVE_DECIMAL_PATTERN.test(rawAmount)) {
    throw new Error(`Invalid total cost amount for ${currency}: ${rawAmount}`);
  }

  const amount = Number(rawAmount);
  if (!Number.isFinite(amount)) {
    throw new Error(`Non-finite total cost amount for ${currency}: ${rawAmount}`);
  }

  return { currency, amount };
}


export function mapTotalCostsDTOToPrices(dto: RestTotalCostsDTO): Price[] {
  const prices: Price[] = [];

  for (const [currency, rawAmount] of Object.entries(dto.totals)) {
    prices.push(mapCostDtoToPrice(currency, rawAmount));
  }

  return prices;
}
