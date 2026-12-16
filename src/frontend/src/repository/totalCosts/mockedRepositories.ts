import { RenewalPeriodUnitEnum, type RenewalPeriodUnit } from "@/domain/domain";
import type { SubscriptionRepository } from "@/repository/subscriptions/repositories";
import type { RestTotalCostAmountsDTO, RestTotalCostsDTO } from "./dto/totalCostDto";
import type { TotalCostRepository } from "./repositories";

const PERIODS_PER_YEAR: Record<RenewalPeriodUnit, number> = {
  [RenewalPeriodUnitEnum.DAYS]: 365,
  [RenewalPeriodUnitEnum.WEEKS]: 52,
  [RenewalPeriodUnitEnum.MONTHS]: 12,
  [RenewalPeriodUnitEnum.YEARS]: 1,
};

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export class MockedTotalCostRepository implements TotalCostRepository {
  constructor(private readonly subscriptionRepository: SubscriptionRepository) {}

  async getTotalCosts(): Promise<RestTotalCostsDTO> {
    const subscriptions = await this.subscriptionRepository.findAll();
    const yearlyCentsByCurrency = new Map<string, number>();

    for (const subscription of subscriptions) {
      const periodsPerYear = PERIODS_PER_YEAR[subscription.renewal.unit];
      const renewalAmount = subscription.renewal.amount || 1;

      // multiply price by full cycle count of renewal period (for example, 12 for monthly) 
      // and divide by renewal amount (for example 2, when the abo is renewed every 2 months)
      const yearlyCents = Math.round(
        (subscription.price.amount * periodsPerYear * 100) / renewalAmount,
      );
      const currency = subscription.price.currency;
      yearlyCentsByCurrency.set(currency, (yearlyCentsByCurrency.get(currency) ?? 0) + yearlyCents);
    }

    const totals: Record<string, RestTotalCostAmountsDTO> = {};
    for (const [currency, yearlyCents] of yearlyCentsByCurrency.entries()) {
      totals[currency] = {
        monthly: formatCents(Math.round(yearlyCents / 12)),
        yearly: formatCents(yearlyCents),
      };
    }

    return { totals };
  }
}
