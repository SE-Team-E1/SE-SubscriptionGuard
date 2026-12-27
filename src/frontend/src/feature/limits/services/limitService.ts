import { validateLimitSettings, type Limit, type LimitChanges, type LimitSettings, type LimitSummary } from "@/domain/limitModel";
import { EntityId, type Category } from "@/domain/subscriptionModel";
import {
  mapLimitChangesToDTO,
  mapLimitDTOtoSummary,
  mapNewLimitToDTO,
} from "@/repository/limits/mapper/limitMapper";
import type { LimitRepository } from "@/repository/limits/repositories";
import type { RestLimitDTO } from "@/repository/limits/dto/limitDto";
import { mapCategoryDTOtoEntity } from "@/repository/subscriptions/mapper/categoryMapper";
import type { CategoryRepository } from "@/repository/subscriptions/repositories";

type LimitCategoryError = LimitSummary & {
  categoryError: "missing" | "lookup-failed";
  resolvedCategories: readonly Category[];
  unresolvedCategoryIds: readonly string[];
};

export type LimitReadResult = Limit | LimitCategoryError;

type CategoryLookup = ReadonlyMap<string, Category>;

function resolveCategories(
  limit: LimitSummary,
  ids: readonly string[] | null,
  lookup: CategoryLookup | undefined,
): LimitReadResult {
  if (ids === null) return { ...limit, categories: null };

  const resolvedCategories: Category[] = [];
  const unresolvedCategoryIds: string[] = [];
  for (const id of ids) {
    const category = lookup?.get(id);
    if (category) resolvedCategories.push(category);
    else unresolvedCategoryIds.push(id);
  }
  if (unresolvedCategoryIds.length === 0) return { ...limit, categories: resolvedCategories };
  return {
    ...limit,
    categoryError: lookup ? "missing" : "lookup-failed",
    resolvedCategories,
    unresolvedCategoryIds,
  };
}

export class LimitService {
  constructor(
    private readonly repository: LimitRepository,
    private readonly categoryRepository: Pick<CategoryRepository, "findAll">,
  ) {}

  async listLimits(): Promise<LimitReadResult[]> {
    const dtos = await this.repository.findAll();
    const lookup = dtos.some(({ categoriesId }) => categoriesId !== null) ? await this.loadCategoryLookup() : undefined;
    return dtos.map((dto) => resolveCategories(mapLimitDTOtoSummary(dto), dto.categoriesId, lookup));
  }

  async retryLimitCategories(limits: LimitReadResult[]): Promise<LimitReadResult[]> {
    if (!limits.some((limit) => "categoryError" in limit && limit.categoryError === "lookup-failed")) return limits;
    const lookup = await this.loadCategoryLookup();
    if (!lookup) return limits;
    return limits.map((limit) => {
      if (!("categoryError" in limit) || limit.categoryError !== "lookup-failed") return limit;
      const { categoryError, resolvedCategories, unresolvedCategoryIds, ...summary } = limit;
      return resolveCategories(summary, unresolvedCategoryIds, lookup);
    });
  }

  private async loadCategoryLookup(): Promise<CategoryLookup | undefined> {
    try {
      const categories = (await this.categoryRepository.findAll()).map(mapCategoryDTOtoEntity);
      return new Map(categories.map((category) => [category.id.value, category]));
    } catch {
      return undefined;
    }
  }

  private async readSavedLimit(dto: RestLimitDTO, selected: readonly Category[] = []): Promise<LimitReadResult> {
    const summary = mapLimitDTOtoSummary(dto);
    const ids = dto.categoriesId;
    if (ids === null) return { ...summary, categories: null };
    const selectedById = new Map(selected.map((category) => [category.id.value, category]));
    const lookup = ids.every((id) => selectedById.has(id)) ? selectedById : await this.loadCategoryLookup();
    return resolveCategories(summary, ids, lookup);
  }

  async createLimit(settings: LimitSettings): Promise<LimitReadResult> {
    validateLimitSettings(settings);
    const dto = mapNewLimitToDTO(settings, EntityId.new().value, new Date());
    return this.readSavedLimit(await this.repository.insert(dto), settings.categories ?? []);
  }

  async updateLimit(id: string, changes: LimitChanges): Promise<LimitReadResult> {
    // The backend validates the combined settings if the patch omits unit or quantity.
    validateLimitSettings(changes);
    return this.readSavedLimit(await this.repository.update(id, mapLimitChangesToDTO(changes)), changes.categories ?? []);
  }

  deleteLimit(id: string): Promise<void> {
    return this.repository.remove(id);
  }

  async listCategories(): Promise<Category[]> {
    return (await this.categoryRepository.findAll()).map(mapCategoryDTOtoEntity);
  }
}
