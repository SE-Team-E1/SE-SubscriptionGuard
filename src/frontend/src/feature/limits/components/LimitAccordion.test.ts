import { flushPromises, mount } from "@vue/test-utils";
import { mdiDeleteOutline, mdiPencilOutline, mdiPlus, mdiTagOutline } from "@mdi/js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { mdi } from "vuetify/iconsets/mdi-svg";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import type { Limit, LimitSettings, LimitSummary } from "@/domain/limitModel";
import type { LimitReadResult } from "../services/limitService";
import { Category, EntityId } from "@/domain/subscriptionModel";
import OverviewView from "@/feature/overview/view/OverviewView.vue";

function makeSummary(id: string, used: number): LimitSummary {
  return {
    id,
    createdAt: new Date(),
    unit: "COUNT",
    quantity: 100,
    period: "monthly",
    usage: { used, excludedByCategoryCount: 0, excludedByCurrencyCount: 0 },
  };
}

function makeLimit(id: string, used: number, overrides: Partial<Limit> = {}): Limit {
  return { ...makeSummary(id, used), categories: null, ...overrides };
}

function mountOverview(
  listLimits: (() => Promise<LimitReadResult[]>) | null,
  retryLimitCategories: (limits: LimitReadResult[]) => Promise<LimitReadResult[]> = vi.fn(async (limits) => limits),
  router?: ReturnType<typeof createRouter>,
  deleteLimit: (id: string) => Promise<void> = vi.fn(async () => {}),
  createLimit: (settings: LimitSettings) => Promise<LimitReadResult> = vi.fn(async (settings) => makeLimit("created", 0, settings)),
  listCategories: () => Promise<Category[]> = vi.fn(async () => []),
  updateLimit: (id: string, changes: LimitSettings) => Promise<LimitReadResult> = vi.fn(async (id, changes) => makeLimit(id, 10, changes)),
) {
  const vuetify = createVuetify({ components, directives, icons: { defaultSet: "mdi", sets: { mdi } } });
  return mount(router ? RouterView : OverviewView, {
    global: {
      plugins: router ? [vuetify, router] : [vuetify],
      stubs: { TotalCostAccordion: true },
      provide: {
        limitService: listLimits
          ? { listLimits, retryLimitCategories, deleteLimit, createLimit, updateLimit, listCategories }
          : null,
      },
    },
  });
}

async function openLimitActions(wrapper: ReturnType<typeof mountOverview>) {
  await wrapper.get(".v-expansion-panel-title").trigger("click");
  const row = wrapper.get(".limit-row");
  await row.get(".v-expansion-panel-title").trigger("click");
  return row.get('button[aria-label^="Limit löschen"]');
}

describe("Abo-Limits on the overview", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("summarizes the most-used limit and marks the threshold only for overage", async () => {
    const wrapper = mountOverview(async () => [
      makeLimit("within", 73),
      makeLimit("exact", 100),
      makeLimit("over", 112, { unit: "EUR", period: "yearly" }),
    ]);
    await flushPromises();

    const header = wrapper.get(".v-expansion-panel-title");
    expect(header.text()).toMatch(/^2 Limits erreicht\s*Höchste Auslastung\s*112\s*%$/);
    const overshot = header.get<HTMLElement>(".limit-progress--overshot");
    expect(parseFloat(overshot.element.style.getPropertyValue("--limit-fill"))).toBeCloseTo(100 / 112 * 100);
    expect(overshot.find(".limit-progress__marker").exists()).toBe(true);

    await header.trigger("click");
    expect(header.text()).toBe("Abo-Limits");
    const [within, exact, over] = wrapper.findAll(".limit-row");
    const withinTitle = within!.get(".v-expansion-panel-title");
    expect(withinTitle.text()).toMatch(/^Anzahl\s*73\s*%$/);
    expect(within!.get<HTMLElement>(".limit-progress").element.style.getPropertyValue("--limit-fill")).toBe("73%");
    expect(exact!.text()).toContain("Erreicht");
    expect(exact!.find(".limit-progress__marker").exists()).toBe(false);
    expect(over!.text()).toContain("Überschritten");

    await withinTitle.trigger("click");
    expect(within!.get(".v-expansion-panel-text").text()).toMatch(/73 \/ 100/);
    expect(within!.get(".v-expansion-panel-text").text()).not.toContain("Monatlich");
    await over!.get(".v-expansion-panel-title").trigger("click");
    expect(over!.get(".v-expansion-panel-text").text()).toMatch(/Jährlich\s*·\s*/);
  });

  test("shows only three overlapping category icons, then all categories in the details", async () => {
    const categories = ["Filme", "Sport", "Musik", "Zeitung"].map((name, index) => Category.rehydrate({
      id: EntityId.fromString(`00000000-0000-0000-0000-00000000000${index}`), name, icon: mdiTagOutline,
    }));
    const wrapper = mountOverview(async () => [
      { ...makeSummary("filtered", 10), categoryError: "missing", resolvedCategories: categories, unresolvedCategoryIds: ["missing"] },
      makeLimit("all", 4),
    ]);
    await flushPromises();
    expect(wrapper.text()).toContain("0 Limits erreicht");

    await wrapper.get(".v-expansion-panel-title").trigger("click");
    const addButton = wrapper.get('button[aria-label="Limit hinzufügen"]');
    expect(addButton.attributes("disabled")).toBeUndefined();
    expect(addButton.get("svg path").attributes("d")).toBe(mdiPlus);
    const [filtered, all] = wrapper.findAll(".limit-row");
    expect(filtered!.findAll(".limit-row__bubble")).toHaveLength(4);
    expect(filtered!.get(".limit-row__bubble:last-child").text()).toBe("+2");
    expect(filtered!.find(".v-chip").exists()).toBe(false);
    expect(all!.text()).not.toContain("Alle Kategorien");

    await filtered!.get(".v-expansion-panel-title").trigger("click");
    expect(filtered!.findAll(".v-chip").map((chip) => chip.text())).toEqual([
      "Filme", "Sport", "Musik", "Zeitung", "Unbekannte Kategorie",
    ]);
    const editButton = filtered!.get('button[disabled][aria-label="Limit bearbeiten"]');
    const deleteButton = filtered!.get('button[aria-label^="Limit löschen"]');
    expect(editButton.get("svg path").attributes("d")).toBe(mdiPencilOutline);
    expect(deleteButton.get("svg path").attributes("d")).toBe(mdiDeleteOutline);
    expect(deleteButton.attributes("disabled")).toBeUndefined();
    await all!.get(".v-expansion-panel-title").trigger("click");
    expect(all!.text()).toContain("Alle Kategorien");
    expect(all!.text()).toContain("nicht einzelne Abbuchungen");
  });

  test("shows loading, supports retry after a failed request and distinguishes an empty result", async () => {
    const listLimits = vi.fn<() => Promise<LimitReadResult[]>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce([]);
    const retryLimitCategories = vi.fn();
    const wrapper = mountOverview(listLimits, retryLimitCategories);
    expect(wrapper.text()).toContain("Limits werden geladen");
    expect(wrapper.find(".limit-progress").exists()).toBe(false);
    await flushPromises();
    const errorHeader = wrapper.get(".limits-error");
    expect(errorHeader.get('[role="alert"]').text()).toContain("Limits konnten nicht geladen werden");
    expect(wrapper.find(".v-expansion-panel-title").exists()).toBe(false);
    await errorHeader.get('button[aria-label="Erneut versuchen"]').trigger("click");
    await flushPromises();
    expect(listLimits).toHaveBeenCalledTimes(2);
    expect(retryLimitCategories).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Noch keine Limits vorhanden");
    expect(wrapper.get(".v-expansion-panel-title").attributes("aria-expanded")).toBe("false");
    expect(wrapper.find(".limit-progress").exists()).toBe(false);
  });

  test("keeps limit usage available and retries only categories when the category request fails", async () => {
    const id = EntityId.fromString("00000000-0000-0000-0000-000000000001");
    const listLimits = vi.fn<() => Promise<LimitReadResult[]>>().mockResolvedValue([
      { ...makeSummary("filtered", 20), categoryError: "lookup-failed", resolvedCategories: [], unresolvedCategoryIds: [id.value] },
    ]);
    const retryLimitCategories = vi.fn(async (_limits: LimitReadResult[]): Promise<LimitReadResult[]> => [
      makeLimit("filtered", 20, { categories: [Category.rehydrate({ id, name: "Musik", icon: mdiTagOutline })] }),
    ]);
    const wrapper = mountOverview(listLimits, retryLimitCategories);
    await flushPromises();
    expect(wrapper.text()).toMatch(/Höchste Auslastung\s*20\s*%/);
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    const warning = wrapper.get('[role="status"]');
    expect(warning.text()).toContain("Kategorien konnten nicht geladen werden");
    const row = wrapper.get(".limit-row");
    await row.get(".v-expansion-panel-title").trigger("click");
    expect(row.get(".v-chip").text()).toBe("Unbekannte Kategorie");
    await warning.get("button").trigger("click");
    await flushPromises();
    expect(listLimits).toHaveBeenCalledTimes(1);
    expect(retryLimitCategories).toHaveBeenCalledTimes(1);
    expect(row.get(".v-chip").text()).toBe("Musik");
  });

  test("shows a configuration error without offering a network retry", async () => {
    const wrapper = mountOverview(null);
    await flushPromises();
    const errorHeader = wrapper.get(".limits-error");
    expect(errorHeader.get('[role="alert"]').text()).toBe("Limit-Übersicht nicht verfügbar.");
    expect(errorHeader.find("button").exists()).toBe(false);
  });

  test("fetches fresh usage when returning to the overview and rounds only the displayed value", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/overview", component: OverviewView },
        { path: "/add", component: { render: () => null } },
      ],
    });
    const listLimits = vi.fn<() => Promise<LimitReadResult[]>>()
      .mockResolvedValueOnce([makeLimit("limit", 1, { quantity: 3 })])
      .mockResolvedValueOnce([makeLimit("limit", 2, { quantity: 3 })]);
    await router.push("/overview");
    const wrapper = mountOverview(listLimits, undefined, router);
    await flushPromises();
    expect(wrapper.text()).toMatch(/Höchste Auslastung\s*33\s*%/);

    await router.push("/add");
    await flushPromises();
    expect(wrapper.find(".limit-progress").exists()).toBe(false);
    await router.push("/overview");
    await flushPromises();
    expect(listLimits).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toMatch(/Höchste Auslastung\s*67\s*%/);
    const bar = wrapper.get<HTMLElement>(".limit-progress");
    expect(parseFloat(bar.element.style.getPropertyValue("--limit-fill"))).toBeCloseTo(200 / 3);
  });

  test("deletes a limit only after the delete button is held for 4 seconds", async () => {
    vi.useFakeTimers();
    const deleteLimit = vi.fn(async () => {});
    const wrapper = mountOverview(async () => [makeLimit("keep", 10)], undefined, undefined, deleteLimit);
    await flushPromises();
    const deleteButton = await openLimitActions(wrapper);

    await deleteButton.trigger("pointerdown");
    await vi.advanceTimersByTimeAsync(2000);
    expect(deleteButton.classes()).toContain("hold-button--holding");
    expect(deleteLimit).not.toHaveBeenCalled();
    await deleteButton.trigger("pointerup");
    await vi.advanceTimersByTimeAsync(4000);
    expect(deleteLimit).not.toHaveBeenCalled();
    expect(wrapper.find(".limit-row").exists()).toBe(true);

    await deleteButton.trigger("pointerdown");
    await vi.advanceTimersByTimeAsync(4000);
    await flushPromises();
    expect(deleteLimit).toHaveBeenCalledWith("keep");
    expect(wrapper.find(".limit-row").exists()).toBe(false);
    expect(wrapper.text()).toContain("Noch keine Limits vorhanden");
  });

  test("keeps the limit and shows an error when deletion fails", async () => {
    vi.useFakeTimers();
    const deleteLimit = vi.fn(async () => {
      throw new Error("network");
    });
    const wrapper = mountOverview(async () => [makeLimit("keep", 10)], undefined, undefined, deleteLimit);
    await flushPromises();
    const deleteButton = await openLimitActions(wrapper);

    await deleteButton.trigger("pointerdown");
    await vi.advanceTimersByTimeAsync(4000);
    await flushPromises();
    expect(deleteLimit).toHaveBeenCalledWith("keep");
    expect(wrapper.find(".limit-row").exists()).toBe(true);
    const notice = wrapper.get(".limit-notice");
    expect(notice.attributes("role")).toBe("alert");
    expect(notice.text()).toBe("Limit konnte nicht gelöscht werden.");
    expect(notice.find(".limit-notice__progress").exists()).toBe(true);

    await vi.advanceTimersByTimeAsync(4000);
    expect(wrapper.find(".limit-notice").exists()).toBe(false);
    expect(wrapper.find(".limit-row").exists()).toBe(true);
  });

  test("opens an inline add form, hides period for count limits and keeps the draft after collapsing", async () => {
    const wrapper = mountOverview(async () => [makeLimit("existing", 10)]);
    await flushPromises();
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    await wrapper.get('button[aria-label="Limit hinzufügen"]').trigger("click");
    await flushPromises();

    const form = wrapper.get(".limit-add-form");
    expect(form.text()).toContain("Einheit");
    expect(form.text()).toContain("Menge");
    expect(form.text()).toContain("Alle und alle zukünftigen");
    expect(form.text()).toContain("Kategorie wählen");
    expect(form.text()).not.toContain("Zeitraum");
    expect(wrapper.find('button[aria-label="Limit hinzufügen abbrechen"]').exists()).toBe(true);

    await form.get('input[inputmode="decimal"]').setValue("12");
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    expect(wrapper.get(".v-expansion-panel-title").attributes("aria-expanded")).toBe("false");
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    expect(wrapper.get('.limit-add-form input[inputmode="decimal"]').element).toHaveProperty("value", "12");
  });

  test("creates a count limit for all categories and closes the form", async () => {
    const createLimit = vi.fn(async (settings: LimitSettings) => makeLimit("created", 0, settings));
    const wrapper = mountOverview(async () => [], undefined, undefined, undefined, createLimit);
    await flushPromises();
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    await wrapper.get('button[aria-label="Limit hinzufügen"]').trigger("click");
    await flushPromises();

    await wrapper.get('.limit-add-form input[inputmode="decimal"]').setValue("5");
    await wrapper.get(".limit-add-form").trigger("submit");
    await flushPromises();

    expect(createLimit).toHaveBeenCalledWith({
      unit: "COUNT",
      quantity: 5,
      period: "monthly",
      categories: null,
    });
    expect(wrapper.find(".limit-add-form").exists()).toBe(false);
    expect(wrapper.get(".limit-row").text()).toContain("Anzahl");
  });

  test("shows precise validation errors and highlights the invalid fields", async () => {
    const createLimit = vi.fn(async (settings: LimitSettings) => makeLimit("created", 0, settings));
    const wrapper = mountOverview(async () => [], undefined, undefined, undefined, createLimit);
    await flushPromises();
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    await wrapper.get('button[aria-label="Limit hinzufügen"]').trigger("click");
    await flushPromises();

    await wrapper.get('.limit-add-form input[inputmode="decimal"]').setValue("-2");
    await flushPromises();
    expect(createLimit).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toContain("Die Menge darf nicht negativ sein.");
    expect(wrapper.find(".limit-add-form .v-input--error").exists()).toBe(true);

    await wrapper.get('.limit-add-form input[inputmode="decimal"]').setValue("2,5");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain("Anzahl-Limits brauchen eine ganze Zahl.");

    const allCategories = wrapper.get(".limit-add-form .v-switch input");
    await allCategories.setValue(false);
    await wrapper.get('.limit-add-form input[inputmode="decimal"]').setValue("3");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain("Bitte mindestens eine Kategorie wählen oder alle Kategorien aktivieren.");
    expect(wrapper.find(".limit-add-form__categories--error").exists()).toBe(true);
  });

  test("edits a limit in place, greys stale usage and saves through update", async () => {
    vi.useFakeTimers();
    const updateLimit = vi.fn(async (id: string, changes: LimitSettings) => makeLimit(id, 10, changes));
    const wrapper = mountOverview(
      async () => [makeLimit("edit-me", 10)],
      undefined, undefined, undefined, undefined, undefined, updateLimit,
    );
    await flushPromises();
    await wrapper.get(".v-expansion-panel-title").trigger("click");
    const row = wrapper.get(".limit-row");
    await row.get(".v-expansion-panel-title").trigger("click");
    await row.get('button[aria-label="Limit bearbeiten"]').trigger("click");
    await flushPromises();

    expect(row.find(".limit-progress--inactive").exists()).toBe(true);
    expect(row.get(".limit-row__percent").classes()).toContain("limit-row__percent--stale");
    expect(row.text()).not.toContain("nicht einzelne Abbuchungen");
    expect(row.get(".v-expansion-panel-text").text()).not.toMatch(/10\s*\/\s*100/);
    expect(row.find(".limit-row__edit").exists()).toBe(true);
    expect(row.find('button[aria-label^="Bearbeiten abbrechen"]').exists()).toBe(true);
    expect(row.find('button[aria-label^="Limit löschen"]').exists()).toBe(false);
    expect(row.get('button[aria-label^="Limit speichern"]').attributes("disabled")).toBeDefined();

    await row.get('input[inputmode="decimal"]').setValue("-2");
    expect(row.get('button[aria-label^="Limit speichern"]').attributes("disabled")).toBeDefined();
    await row.get('input[inputmode="decimal"]').setValue("20");
    const saveButton = row.get('button[aria-label^="Limit speichern"]');
    expect(saveButton.attributes("disabled")).toBeUndefined();
    await saveButton.trigger("pointerdown");
    await vi.advanceTimersByTimeAsync(400);
    expect(saveButton.classes()).toContain("hold-button--holding");
    expect(updateLimit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(700);
    await flushPromises();
    expect(updateLimit).toHaveBeenCalledWith("edit-me", {
      unit: "COUNT",
      quantity: 20,
      period: "monthly",
      categories: null,
    });
    expect(row.find(".limit-row__edit").exists()).toBe(false);
  });
});
