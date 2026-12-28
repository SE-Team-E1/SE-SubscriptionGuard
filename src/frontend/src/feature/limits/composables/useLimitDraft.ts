import { computed, ref, shallowRef } from "vue";
import { Currency } from "@/domain/domain";
import { validateLimitSettings, type Limit, type LimitChanges, type LimitSettings, type LimitUnit } from "@/domain/limitModel";
import type { Category } from "@/domain/subscriptionModel";
import type { LimitReadResult } from "../services/limitService";

export interface LimitDraft {
  unit: LimitUnit;
  quantity: string;
  period: Limit["period"];
  allCategories: boolean;
  selectedCategoryIds: string[];
}

export interface LimitDraftErrors {
  quantity: string | null;
  categories: string | null;
  form: string | null;
}

export const limitUnits: LimitUnit[] = ["COUNT", Currency.EUR, Currency.USD, Currency.GBP];
export const limitPeriods: Limit["period"][] = ["monthly", "yearly"];

const MAX_QUANTITY = 99_999_999.99;

function emptyLimitDraft(): LimitDraft {
  return {
    unit: "COUNT",
    quantity: "",
    period: "monthly",
    allCategories: true,
    selectedCategoryIds: [],
  };
}

function categoriesOf(limit: LimitReadResult): readonly Category[] | null {
  return "categoryError" in limit ? limit.resolvedCategories : limit.categories;
}

function draftFromLimit(limit: LimitReadResult): LimitDraft {
  const categories = categoriesOf(limit);
  return {
    unit: limit.unit,
    quantity: String(limit.quantity),
    period: limit.period,
    allCategories: categories === null,
    selectedCategoryIds: categories?.map((category) => category.id.value) ?? [],
  };
}

function parseQuantity(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

function quantityError(unit: LimitUnit, raw: string): string | null {
  const quantity = parseQuantity(raw);
  if (quantity === null) return "Bitte eine Menge angeben.";
  if (!Number.isFinite(quantity)) return "Die Menge muss eine Zahl sein.";
  if (quantity < 0) return "Die Menge darf nicht negativ sein.";
  if (quantity === 0) return "Die Menge muss größer als 0 sein.";
  if (quantity > MAX_QUANTITY) return `Die Menge darf höchstens ${MAX_QUANTITY.toFixed(unit === "COUNT" ? 0 : 2)} sein.`;
  if (unit === "COUNT" && !Number.isInteger(quantity)) return "Anzahl-Limits brauchen eine ganze Zahl.";
  if (Math.round(quantity * 100) / 100 !== quantity) return "Die Menge darf höchstens zwei Nachkommastellen haben.";
  return null;
}

function sameQuantity(left: string, right: string): boolean {
  const parsedLeft = parseQuantity(left);
  const parsedRight = parseQuantity(right);
  if (
    parsedLeft !== null && parsedRight !== null
    && Number.isFinite(parsedLeft) && Number.isFinite(parsedRight)
  ) {
    return parsedLeft === parsedRight;
  }
  return left.trim() === right.trim();
}

function sameCategories(left: LimitDraft, right: LimitDraft): boolean {
  if (left.allCategories !== right.allCategories) return false;
  if (left.allCategories) return true;
  if (left.selectedCategoryIds.length !== right.selectedCategoryIds.length) return false;
  const selected = new Set(left.selectedCategoryIds);
  return right.selectedCategoryIds.every((id) => selected.has(id));
}

function sameDraft(left: LimitDraft, right: LimitDraft): boolean {
  if (left.unit !== right.unit || !sameQuantity(left.quantity, right.quantity)) return false;
  if (left.unit !== "COUNT" && left.period !== right.period) return false;
  return sameCategories(left, right);
}

function mergeCategories(primary: readonly Category[], extra: readonly Category[]): Category[] {
  const byId = new Map(primary.map((category) => [category.id.value, category]));
  for (const category of extra) {
    if (!byId.has(category.id.value)) byId.set(category.id.value, category);
  }
  return [...byId.values()];
}

export function useLimitDraft(
  createLimit: (settings: LimitSettings) => Promise<unknown>,
  updateLimit: (id: string, changes: LimitChanges) => Promise<unknown>,
  listCategories: () => Promise<Category[]>,
) {
  const adding = ref(false);
  const editingId = ref<string | null>(null);
  const draft = ref<LimitDraft>(emptyLimitDraft());
  const baseline = ref<LimitDraft | null>(null);
  const categories = shallowRef<Category[]>([]);
  const categoriesFailed = ref(false);
  const saving = ref(false);
  const formError = ref<string | null>(null);
  const quantityTouched = ref(false);
  const categoriesTouched = ref(false);
  const submitted = ref(false);
  const showPeriod = computed(() => draft.value.unit !== "COUNT");
  const selectedCategories = computed(() =>
    categories.value.filter((category) => draft.value.selectedCategoryIds.includes(category.id.value)),
  );
  const availableCategories = computed(() =>
    categories.value.filter((category) => !draft.value.selectedCategoryIds.includes(category.id.value)),
  );
  const quantityMessage = computed(() => {
    if (!quantityTouched.value && !submitted.value && !draft.value.quantity.trim()) return null;
    return quantityError(draft.value.unit, draft.value.quantity);
  });
  const categoryIssue = computed(() => {
    if (draft.value.allCategories) return null;
    if (categoriesFailed.value) return "Kategorien konnten nicht geladen werden.";
    if (draft.value.selectedCategoryIds.length === 0) {
      return "Bitte mindestens eine Kategorie wählen oder alle Kategorien aktivieren.";
    }
    if (selectedCategories.value.length !== draft.value.selectedCategoryIds.length) {
      return "Die ausgewählten Kategorien sind nicht verfügbar.";
    }
    return null;
  });
  const categoriesMessage = computed(() => {
    if (!categoriesTouched.value && !submitted.value) return null;
    return categoryIssue.value;
  });
  const errors = computed<LimitDraftErrors>(() => ({
    quantity: quantityMessage.value,
    categories: categoriesMessage.value,
    form: formError.value,
  }));
  const errorMessages = computed(() =>
    [errors.value.quantity, errors.value.categories, errors.value.form].filter((message): message is string => Boolean(message)),
  );
  const hasChanges = computed(() => !baseline.value || !sameDraft(draft.value, baseline.value));
  const draftValid = computed(() =>
    quantityError(draft.value.unit, draft.value.quantity) === null && categoryIssue.value === null,
  );
  const canSave = computed(() => draftValid.value && hasChanges.value);

  function patch(changes: Partial<LimitDraft>): void {
    draft.value = { ...draft.value, ...changes };
  }

  function resetValidation(): void {
    formError.value = null;
    quantityTouched.value = false;
    categoriesTouched.value = false;
    submitted.value = false;
  }

  function setUnit(unit: LimitUnit): void {
    patch({ unit });
    formError.value = null;
  }

  function setQuantity(quantity: string | null): void {
    quantityTouched.value = true;
    patch({ quantity: quantity ?? "" });
    formError.value = null;
  }

  function setPeriod(period: Limit["period"]): void {
    patch({ period });
  }

  function setAllCategories(allCategories: boolean | null): void {
    categoriesTouched.value = true;
    const enabled = Boolean(allCategories);
    patch({
      allCategories: enabled,
      selectedCategoryIds: enabled ? [] : draft.value.selectedCategoryIds,
    });
    formError.value = null;
  }

  function selectCategory(id: string | null): void {
    if (!id || draft.value.allCategories || draft.value.selectedCategoryIds.includes(id)) return;
    if (!categories.value.some((category) => category.id.value === id)) return;
    categoriesTouched.value = true;
    patch({ selectedCategoryIds: [...draft.value.selectedCategoryIds, id] });
    formError.value = null;
  }

  function removeCategory(id: string): void {
    categoriesTouched.value = true;
    patch({ selectedCategoryIds: draft.value.selectedCategoryIds.filter((current) => current !== id) });
    formError.value = null;
  }

  function validateDraft(): LimitSettings | null {
    submitted.value = true;
    quantityTouched.value = true;
    categoriesTouched.value = true;
    formError.value = null;
    if (quantityMessage.value || categoriesMessage.value) return null;

    const settings: LimitSettings = {
      unit: draft.value.unit,
      quantity: parseQuantity(draft.value.quantity) as number,
      period: draft.value.unit === "COUNT" ? "monthly" : draft.value.period,
      categories: draft.value.allCategories ? null : selectedCategories.value,
    };
    validateLimitSettings(settings);
    return settings;
  }

  async function loadCategories(seed: readonly Category[] = []): Promise<void> {
    categoriesFailed.value = false;
    try {
      categories.value = mergeCategories(await listCategories(), seed);
    } catch {
      categories.value = [...seed];
      categoriesFailed.value = seed.length === 0;
    }
  }

  async function open(): Promise<void> {
    adding.value = true;
    editingId.value = null;
    baseline.value = null;
    draft.value = emptyLimitDraft();
    resetValidation();
    await loadCategories();
  }

  async function openEdit(limit: LimitReadResult): Promise<void> {
    if ("categoryError" in limit) return;
    adding.value = false;
    editingId.value = limit.id;
    draft.value = draftFromLimit(limit);
    baseline.value = draftFromLimit(limit);
    resetValidation();
    await loadCategories(limit.categories ?? []);
  }

  function close(): void {
    adding.value = false;
    editingId.value = null;
    baseline.value = null;
    draft.value = emptyLimitDraft();
    resetValidation();
  }

  async function save(): Promise<void> {
    if (editingId.value && !hasChanges.value) return;
    saving.value = true;
    const settings = validateDraft();
    if (!settings) {
      saving.value = false;
      return;
    }
    try {
      if (editingId.value) await updateLimit(editingId.value, settings);
      else await createLimit(settings);
      close();
    } catch {
      formError.value = "Limit konnte nicht gespeichert werden.";
    } finally {
      saving.value = false;
    }
  }

  return {
    adding, editingId, draft, categories, selectedCategories, availableCategories,
    categoriesFailed, saving, errors, errorMessages, showPeriod, hasChanges, canSave,
    setUnit, setQuantity, setPeriod, setAllCategories, selectCategory, removeCategory,
    open, openEdit, close, save,
  };
}

export type LimitDraftApi = ReturnType<typeof useLimitDraft>;
