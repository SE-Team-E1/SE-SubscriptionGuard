import type { Limit, LimitUnit } from "@/domain/limitModel";

const percentage = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 0 });
const quantity = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

export function formatPercent(percent: number): string {
  const formatted = percentage.format(percent / 100);
  // if (percent !== 100 && formatted === percentage.format(1)) {
  //   return `${percent < 100 ? "<" : ">"} ${formatted}`;
  // }
  return formatted;
}

export function formatQuantity(value: number, unit: LimitUnit): string {
  if (unit === "COUNT") return quantity.format(value);
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: unit }).format(value);
}

export function formatLimitUnit(unit: LimitUnit): string {
  return unit === "COUNT" ? "Anzahl" : unit;
}

export function formatLimitPeriod(period: Limit["period"]): string {
  return period === "monthly" ? "Monatlich" : "Jährlich";
}
