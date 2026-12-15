export enum RenewalPeriodUnitEnum {
  DAYS = "days",
  WEEKS = "weeks",
  MONTHS = "months",
  YEARS = "years"
}
export type RenewalPeriodUnit = RenewalPeriodUnitEnum

export interface RenewalPeriod {
  amount: number;
  unit: RenewalPeriodUnit;
}

export interface Price {
  amount: number;
  currency: Currency;
}

export interface TotalCost {
  currency: Currency;
  monthly: number;
  yearly: number;
}

export interface Rating {
  value: number;
}

export enum Currency {
  EUR = "EUR",
  USD = "USD",
  GBP = "GBP",
}

export const currencySymbols: Record<Currency, string> = {
  [Currency.EUR]: "€",
  [Currency.USD]: "$",
  [Currency.GBP]: "£",
}
