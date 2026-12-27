import { beforeEach, describe, expect, test, vi } from "vitest";
import type { LimitSettings } from "@/domain/limitModel";
import { Category, EntityId } from "@/domain/subscriptionModel";
import type { LimitRepository } from "@/repository/limits/repositories";
import type { RestLimitDTO } from "@/repository/limits/dto/limitDto";
import type { CategoryRepository } from "@/repository/subscriptions/repositories";
import { LimitService } from "./limitService";

const categoryDto = { id: "00000000-0000-0000-0000-000000000001", name: "Streaming", icon: "mdi-play" };
const category = Category.rehydrate({ ...categoryDto, id: EntityId.fromString(categoryDto.id) });
const baseSettings = { unit: "EUR", quantity: 40.50, period: "monthly" } as const;
const settings: LimitSettings = { ...baseSettings, categories: [category] };
const saved: RestLimitDTO = {
  unit: "EUR", quantity: 40.50, period: "monthly", categoriesId: [categoryDto.id],
  id: "550e8400-e29b-41d4-a716-446655440000",
  createdAt: "2026-12-21T09:30:00Z",
  usage: { used: 10, excludedByCategoryCount: 1, excludedByCurrencyCount: 0 },
};

describe("LimitService", () => {
  const repository = {
    findAll: vi.fn<LimitRepository["findAll"]>(),
    insert: vi.fn<LimitRepository["insert"]>(),
    update: vi.fn<LimitRepository["update"]>(),
    remove: vi.fn<LimitRepository["remove"]>(),
  };
  const categoryRepository = { findAll: vi.fn<CategoryRepository["findAll"]>() };
  const service = new LimitService(repository, categoryRepository);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  test("lists limits with domain categories looked up once per batch", async () => {
    repository.findAll.mockResolvedValueOnce([saved, { ...saved, categoriesId: [categoryDto.id, "missing"] }]);
    categoryRepository.findAll.mockResolvedValueOnce([categoryDto]);

    const [limit, otherLimit] = await service.listLimits();
    expect(limit).toEqual({
      ...baseSettings, id: saved.id, createdAt: new Date(saved.createdAt), usage: saved.usage,
      categories: [category],
    });
    expect(limit && "categories" in limit && limit.categories?.[0]).toBeInstanceOf(Category);
    expect(otherLimit).toMatchObject({
      categoryError: "missing", resolvedCategories: [category], unresolvedCategoryIds: ["missing"],
    });
    expect(categoryRepository.findAll).toHaveBeenCalledTimes(1);
  });

  test("does not fetch categories for unfiltered limits", async () => {
    repository.findAll.mockResolvedValueOnce([{ ...saved, categoriesId: null }]);
    const [limit] = await service.listLimits();
    expect(limit).toMatchObject({ categories: null });
    expect(categoryRepository.findAll).not.toHaveBeenCalled();
  });

  test("keeps usage on a category outage and resolves categories on retry without refetching limits", async () => {
    repository.findAll.mockResolvedValueOnce([saved]);
    categoryRepository.findAll.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce([categoryDto]);
    const limits = await service.listLimits();
    expect(limits[0]?.usage).toEqual(saved.usage);
    expect(limits[0]).toMatchObject({ categoryError: "lookup-failed", unresolvedCategoryIds: [categoryDto.id] });
    const [resolved] = await service.retryLimitCategories(limits);
    expect(resolved).toMatchObject({ categories: [category] });
    expect(resolved).not.toHaveProperty("categoryError");
    expect(repository.findAll).toHaveBeenCalledTimes(1);
  });

  test("creates a limit with a client UUID and an ISO timestamp", async () => {
    repository.insert.mockImplementation(async (payload) => ({ ...payload, usage: saved.usage }));
    const result = await service.createLimit(settings);

    expect(result.id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result).toMatchObject({ categories: [category] });
    expect(categoryRepository.findAll).not.toHaveBeenCalled();
    expect(result.usage).toEqual(saved.usage);
    expect(repository.insert).toHaveBeenCalledWith({
      unit: settings.unit,
      quantity: settings.quantity,
      period: settings.period,
      categoriesId: [categoryDto.id],
      id: result.id,
      createdAt: result.createdAt.toISOString(),
    });
  });

  test.each([0, -1, Infinity, NaN, 100_000_000, 1.001])(
    "rejects invalid quantities before saving (%s)",
    async (quantity) => {
      await expect(service.createLimit({ ...settings, quantity })).rejects.toThrow("quantity");
      expect(repository.insert).not.toHaveBeenCalled();
    },
  );

  test("requires a whole number for count limits", async () => {
    await expect(service.createLimit({ ...settings, unit: "COUNT" })).rejects.toThrow("whole number");
    await expect(service.updateLimit(saved.id, { unit: "COUNT", quantity: 2.5 }))
      .rejects.toThrow("whole number");
    expect(repository.insert).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("rejects an empty selection instead of treating it as all categories", async () => {
    await expect(service.createLimit({ ...settings, categories: [] })).rejects.toThrow("category");
    await expect(service.updateLimit(saved.id, { categories: [] })).rejects.toThrow("category");
    expect(repository.insert).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("passes partial changes and explicit all-categories selection through unchanged", async () => {
    const updated = { ...saved, categoriesId: null, usage: { ...saved.usage, used: 20 } };
    repository.update.mockResolvedValueOnce(updated);

    await expect(service.updateLimit(saved.id, { categories: null })).resolves.toEqual({
      ...baseSettings, id: saved.id, createdAt: new Date(saved.createdAt), categories: null, usage: updated.usage,
    });
    expect(repository.update).toHaveBeenCalledWith(saved.id, { categoriesId: null });
  });

  test("does not send a category filter when it was omitted", async () => {
    repository.update.mockResolvedValueOnce({ ...saved, quantity: 50 });
    categoryRepository.findAll.mockResolvedValueOnce([categoryDto]);

    const limit = await service.updateLimit(saved.id, { quantity: 50 });
    expect(repository.update).toHaveBeenCalledWith(saved.id, { quantity: 50 });
    expect(limit).toMatchObject({ categories: [category] });
  });

  test("serializes selected category objects in PATCH without reloading them", async () => {
    repository.update.mockResolvedValueOnce(saved);

    await expect(service.updateLimit(saved.id, { categories: [category] }))
      .resolves.toMatchObject({ categories: [category] });
    expect(repository.update).toHaveBeenCalledWith(saved.id, { categoriesId: [categoryDto.id] });
    expect(categoryRepository.findAll).not.toHaveBeenCalled();
  });

  test("deletes by public ID", async () => {
    repository.remove.mockResolvedValueOnce(undefined);

    await service.deleteLimit(saved.id);
    expect(repository.remove).toHaveBeenCalledWith(saved.id);
  });

  test("lists categories as domain objects", async () => {
    categoryRepository.findAll.mockResolvedValueOnce([categoryDto]);

    await expect(service.listCategories()).resolves.toEqual([category]);
    expect(categoryRepository.findAll).toHaveBeenCalledTimes(1);
  });
});
