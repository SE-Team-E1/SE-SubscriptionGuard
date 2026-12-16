import { describe, expect, test, vi } from "vitest";
import { Currency, RenewalPeriodUnitEnum, TotalCostPeriodUnitEnum } from "@/domain/domain";
import { MockedSubscriptionRepository } from "@/repository/subscriptions/mockedRepositories";
import type { RestTotalCostAmountsDTO, RestTotalCostsDTO } from "@/repository/totalCosts/dto/totalCostDto";
import { mapTotalCostsDTO } from "@/repository/totalCosts/mapper/totalCostMapper";
import { MockedTotalCostRepository } from "@/repository/totalCosts/mockedRepositories";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories";
import { TotalCostService } from "./totalCostService";

function stubTotalCostRepository(dto: RestTotalCostsDTO): TotalCostRepository {
  return {
    getTotalCosts: () => Promise.resolve(dto),
  };
}

function amounts(monthly: string, yearly: string): RestTotalCostAmountsDTO {
  return { monthly, yearly };
}

function totalCost(currency: Currency, monthly: number, yearly: number) {
  return {
    currency,
    [TotalCostPeriodUnitEnum.MONTHLY]: monthly,
    [TotalCostPeriodUnitEnum.YEARLY]: yearly,
  };
}

describe("mapTotalCostsDTO", () => {
  test("returns an empty array for empty totals", () => {
    expect(mapTotalCostsDTO({ totals: {} })).toEqual([]);
  });

  test("maps valid multi-currency totals with each currency appearing once", () => {
    const result = mapTotalCostsDTO({
      totals: {
        EUR: amounts("20.00", "240.00"),
        USD: amounts("12.50", "150.00"),
        GBP: amounts("0.00", "0.00"),
      },
    });

    expect(result).toEqual([
      totalCost(Currency.EUR, 20, 240),
      totalCost(Currency.USD, 12.5, 150),
      totalCost(Currency.GBP, 0, 0),
    ]);
    expect(new Set(result.map((entry) => entry.currency)).size).toBe(result.length);
  });

  test.each(["-0.01", "-10.00", "-100"])("rejects negative monthly amount %s", (amount) => {
    expect(() => mapTotalCostsDTO({ totals: { EUR: amounts(amount, "0.00") } })).toThrow(
      `Invalid total cost amount for EUR ${TotalCostPeriodUnitEnum.MONTHLY}: ${amount}`,
    );
  });

  test.each(["-0.01", "-10.00"])("rejects negative yearly amount %s", (amount) => {
    expect(() => mapTotalCostsDTO({ totals: { EUR: amounts("0.00", amount) } })).toThrow(
      `Invalid total cost amount for EUR ${TotalCostPeriodUnitEnum.YEARLY}: ${amount}`,
    );
  });

  test.each(["", " ", "abc", "NaN", "Infinity", "12.345", "12,50", ".34", ",34", ".3", ",3"])(
    "rejects malformed monthly amount %s",
    (amount) => {
      expect(() => mapTotalCostsDTO({ totals: { EUR: amounts(amount, "0.00") } })).toThrow(
        `Invalid total cost amount for EUR ${TotalCostPeriodUnitEnum.MONTHLY}: ${amount}`,
      );
    },
  );

  test.each(["", " ", "abc", "NaN", "Infinity", "12.345", "12,50", ".34", ",34", ".3", ",3"])(
    "rejects malformed yearly amount %s",
    (amount) => {
      expect(() => mapTotalCostsDTO({ totals: { EUR: amounts("0.00", amount) } })).toThrow(
        `Invalid total cost amount for EUR ${TotalCostPeriodUnitEnum.YEARLY}: ${amount}`,
      );
    },
  );

  test.each(["CHF", "eur", ""])("rejects unsupported currency %s", (currency) => {
    expect(() =>
      mapTotalCostsDTO({ totals: { [currency]: amounts("10.00", "120.00") } }),
    ).toThrow(`Unsupported currency in total costs: ${currency}`);
  });
});

describe("TotalCostService", () => {
  test("returns an empty list when no subscriptions exist", async () => {
    const subscriptionRepo = new MockedSubscriptionRepository();
    const totalCostRepo = new MockedTotalCostRepository(subscriptionRepo);
    const service = new TotalCostService(totalCostRepo);

    await expect(service.execute()).resolves.toEqual([]);
  });

  test("returns mapped totals from subscriptions grouped by currency", async () => {
    const subscriptionRepo = new MockedSubscriptionRepository([
      {
        id: "11111111-1111-4111-8111-111111111111",
        createdAt: "2026-01-01T00:00:00Z",
        name: "Streaming",
        providerId: "provider-1",
        categoriesId: [],
        price: { amount: 9.99, currency: Currency.EUR },
        renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
        bookingDate: "2026-01-01",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-01-01T00:00:00Z",
        name: "Music",
        providerId: "provider-2",
        categoriesId: [],
        price: { amount: 10.01, currency: Currency.EUR },
        renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
        bookingDate: "2026-01-01",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        createdAt: "2026-01-01T00:00:00Z",
        name: "Cloud",
        providerId: "provider-3",
        categoriesId: [],
        price: { amount: 12.5, currency: Currency.USD },
        renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
        bookingDate: "2026-01-01",
      },
    ]);
    const service = new TotalCostService(new MockedTotalCostRepository(subscriptionRepo));

    await expect(service.execute()).resolves.toEqual([
      totalCost(Currency.EUR, 20, 240),
      totalCost(Currency.USD, 12.5, 150),
    ]);
  });

  test("wraps repository failures with a cause", async () => {
    const failure = new Error("Network unavailable");
    const repo: TotalCostRepository = {
      getTotalCosts: vi.fn().mockRejectedValue(failure),
    };
    const service = new TotalCostService(repo);

    await expect(service.execute()).rejects.toMatchObject({
      message: "Could not load total costs",
      cause: failure,
    });
  });

  test("wraps validation failures for negative amounts with a cause", async () => {
    const service = new TotalCostService(
      stubTotalCostRepository({ totals: { EUR: { monthly: "-5.00", yearly: "0.00" } } }),
    );

    const error: unknown = await service.execute().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Could not load total costs");
    expect((error as Error).cause).toEqual(
      new Error(`Invalid total cost amount for EUR ${TotalCostPeriodUnitEnum.MONTHLY}: -5.00`),
    );
  });
});
