import { beforeEach, describe, expect, test, vi } from "vitest";
import type { LimitSettings } from "@/domain/limitModel";
import type { LimitRepository } from "@/repository/limits/repositories";
import type { RestLimitDTO } from "@/repository/limits/dto/limitDto";
import { LimitService } from "./limitService";

const settings: LimitSettings = {
  unit: "EUR", quantity: 40.50, period: "monthly", categoryIds: ["streaming"],
};
const saved: RestLimitDTO = {
  unit: "EUR", quantity: 40.50, period: "monthly", categoriesId: ["streaming"],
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
  const service = new LimitService(repository);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  test("lists limits with the usage returned by the repository", async () => {
    repository.findAll.mockResolvedValueOnce([saved]);

    await expect(service.listLimits()).resolves.toEqual([{
      ...settings, id: saved.id, createdAt: new Date(saved.createdAt), usage: saved.usage,
    }]);
  });

  test("creates a limit with a client UUID and an ISO timestamp", async () => {
    repository.insert.mockImplementation(async (payload) => ({ ...payload, usage: saved.usage }));

    const result = await service.createLimit(settings);

    expect(result.id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.categoryIds).toEqual(settings.categoryIds);
    expect(result.usage).toEqual(saved.usage);
    expect(repository.insert).toHaveBeenCalledWith({
      unit: settings.unit,
      quantity: settings.quantity,
      period: settings.period,
      categoriesId: settings.categoryIds,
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
    await expect(service.createLimit({ ...settings, categoryIds: [] })).rejects.toThrow("category");
    await expect(service.updateLimit(saved.id, { categoryIds: [] })).rejects.toThrow("category");
    expect(repository.insert).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("passes partial changes and explicit all-categories selection through unchanged", async () => {
    const updated = { ...saved, categoriesId: null, usage: { ...saved.usage, used: 20 } };
    repository.update.mockResolvedValueOnce(updated);

    await expect(service.updateLimit(saved.id, { categoryIds: null })).resolves.toEqual({
      ...settings, id: saved.id, createdAt: new Date(saved.createdAt), categoryIds: null, usage: updated.usage,
    });
    expect(repository.update).toHaveBeenCalledWith(saved.id, { categoriesId: null });
  });

  test("does not send a category filter when it was omitted", async () => {
    repository.update.mockResolvedValueOnce({ ...saved, quantity: 50 });

    await service.updateLimit(saved.id, { quantity: 50 });
    expect(repository.update).toHaveBeenCalledWith(saved.id, { quantity: 50 });
  });

  test("deletes by public ID", async () => {
    repository.remove.mockResolvedValueOnce(undefined);

    await service.deleteLimit(saved.id);
    expect(repository.remove).toHaveBeenCalledWith(saved.id);
  });
});
