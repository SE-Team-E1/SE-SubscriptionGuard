import { describe, expect, test } from "vitest";
import { Currency, RenewalPeriodUnitEnum } from "@/domain/domain";
import { MockedSubscriptionRepository } from "@/repository/subscriptions/mockedRepositories";
import type { RestSubscriptionDTO } from "@/repository/subscriptions/dto/subscriptionDto";
import { MockedTotalCostRepository } from "./mockedRepositories";

function makeSubscriptionDto(
  id: string,
  amount: number,
  currency: Currency,
): RestSubscriptionDTO {
  return {
    id,
    createdAt: new Date().toISOString(),
    name: `Subscription ${id}`,
    price: { amount, currency },
    categoriesId: [],
    providerId: "provider-1",
    bookingDate: new Date().toISOString(),
    renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
  };
}

describe("mocked total cost repository", () => {
  test("returns empty totals when no subscriptions exist", async () => {
    const subscriptionRepo = new MockedSubscriptionRepository();
    const repository = new MockedTotalCostRepository(subscriptionRepo);

    await expect(repository.getTotalCosts()).resolves.toEqual({ totals: {} });
  });

  test("sums subscription prices grouped by currency and reflects newly inserted subscriptions", async () => {
    const subscriptionRepo = new MockedSubscriptionRepository();
    const repository = new MockedTotalCostRepository(subscriptionRepo);

    await subscriptionRepo.insert(makeSubscriptionDto("1", 9.99, Currency.EUR));
    await subscriptionRepo.insert(makeSubscriptionDto("2", 10.01, Currency.EUR));
    await subscriptionRepo.insert(makeSubscriptionDto("3", 12.5, Currency.USD));

    await expect(repository.getTotalCosts()).resolves.toEqual({
      totals: {
        EUR: { monthly: "20.00", yearly: "240.00" },
        USD: { monthly: "12.50", yearly: "150.00" },
      },
    });
  });
});
