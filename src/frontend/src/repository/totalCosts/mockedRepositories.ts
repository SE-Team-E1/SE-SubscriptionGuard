import type { SubscriptionRepository } from "@/repository/subscriptions/repositories";
import type { RestTotalCostsDTO } from "./dto/totalCostDto";
import type { TotalCostRepository } from "./repositories";

export class MockedTotalCostRepository implements TotalCostRepository {
  constructor(private readonly subscriptionRepository: SubscriptionRepository) {}

  async getTotalCosts(): Promise<RestTotalCostsDTO> {
    const subscriptions = await this.subscriptionRepository.findAll();
    const totalsInCents = new Map<string, number>();

    for (const subscription of subscriptions) {
      const currency = subscription.price.currency;
      const cents = Math.round(subscription.price.amount * 100);
      totalsInCents.set(currency, (totalsInCents.get(currency) ?? 0) + cents);
    }

    const totals: Record<string, string> = {};
    for (const [currency, cents] of totalsInCents.entries()) {
      totals[currency] = (cents / 100).toFixed(2);
    }

    return { totals };
  }
}
