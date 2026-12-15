import { nextTick } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import OverviewView from "@/feature/overview/view/OverviewView.vue";
import type { RestTotalCostsDTO } from "@/repository/totalCosts/dto/totalCostDto";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories";

function createRepository(
  impl: () => Promise<RestTotalCostsDTO>,
): TotalCostRepository {
  return {
    getTotalCosts: vi.fn(impl),
  };
}

async function mountOverview(repository: TotalCostRepository) {
  const vuetify = createVuetify({ components, directives });
  const wrapper = mount(OverviewView, {
    global: {
      plugins: [vuetify],
      provide: {
        totalCostRepository: repository,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

describe("TotalCostAccordion on OverviewView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("shows 'Aktuell keine Kosten', hides the end icon, and is not clickable for no totals", async () => {
    const repo = createRepository(() => Promise.resolve({ totals: {} }));
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-title").text()).toBe("Gesamtkosten");
    expect(wrapper.find(".total-cost-summary").text()).toBe("Aktuell keine Kosten");
    expect(wrapper.find(".total-cost-ticker").exists()).toBe(false);
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(false);
    expect(wrapper.find(".total-cost-accordion").classes()).toContain(
      "total-cost-accordion--non-expandable",
    );

    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel").classes()).not.toContain("v-expansion-panel--active");
  });

  test("shows 'Aktuell keine Kosten', hides the end icon, and is not clickable for single empty currency", async () => {
    const repo = createRepository(() => Promise.resolve({ totals: { EUR: { monthly: "0.00", yearly: "0.00" } } }));
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-title").text()).toBe("Gesamtkosten");
    expect(wrapper.find(".total-cost-summary").text()).toBe("Aktuell keine Kosten");
    expect(wrapper.find(".total-cost-ticker").exists()).toBe(false);
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(false);
    expect(wrapper.find(".total-cost-accordion").classes()).toContain(
      "total-cost-accordion--non-expandable",
    );

    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel").classes()).not.toContain("v-expansion-panel--active");
  });

  test("shows 'Aktuell keine Kosten', end icon and is expandable for multiple empty currencies", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "0.00", yearly: "0.00" }, USD: { monthly: "0.00", yearly: "0.00" } } }),
    );
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-summary").text()).toBe("Aktuell keine Kosten");
    expect(wrapper.find(".total-cost-ticker").exists()).toBe(false);
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(true);
    expect(wrapper.find(".total-cost-accordion").classes()).not.toContain(
      "total-cost-accordion--non-expandable",
    );

    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel").classes()).toContain("v-expansion-panel--active");
  });

  test("is not clickable and hides the end icon while loading", async () => {
    let resolveRequest!: (value: RestTotalCostsDTO) => void;
    const repo = createRepository(
      () =>
        new Promise<RestTotalCostsDTO>((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const vuetify = createVuetify({ components, directives });
    const wrapper = mount(OverviewView, {
      global: {
        plugins: [vuetify],
        provide: {
          totalCostRepository: repo,
        },
      },
    });
    await nextTick();

    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(false);
    expect(wrapper.find(".total-cost-accordion").classes()).toContain(
      "total-cost-accordion--non-expandable",
    );

    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel").classes()).not.toContain("v-expansion-panel--active");

    resolveRequest({ totals: { EUR: { monthly: "10.00", yearly: "120.00" }, USD: { monthly: "10.00", yearly: "120.00" } } });
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(true);
    expect(wrapper.find(".total-cost-accordion").classes()).not.toContain(
      "total-cost-accordion--non-expandable",
    );
  });

  test("shows an error message and header reload button without end icon when loading fails", async () => {
    const getTotalCosts = vi
      .fn<() => Promise<RestTotalCostsDTO>>()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({ totals: { EUR: { monthly: "15.00", yearly: "180.00" } } });

    const wrapper = await mountOverview({ getTotalCosts });

    expect(wrapper.find(".total-cost-error").text()).toBe(
      "Kosten konnten nicht abgerufen werden",
    );
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(false);
    expect(wrapper.find(".total-cost-accordion").classes()).toContain(
      "total-cost-accordion--non-expandable",
    );

    // Clicking the accordion header does not expand it
    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();
    expect(wrapper.find(".v-expansion-panel").classes()).not.toContain("v-expansion-panel--active");

    // Clicking the reload button right in the header retries and recovers
    const retryButton = wrapper.find(".total-cost-retry-btn");
    expect(retryButton.exists()).toBe(true);

    await retryButton.trigger("click");
    await flushPromises();

    expect(getTotalCosts).toHaveBeenCalledTimes(2);
    expect(wrapper.find(".total-cost-amount").text()).toBe("15,00 €");
    expect(wrapper.find(".v-expansion-panel-title__icon").exists()).toBe(false); // no end icon caused by singleton currency
    expect(wrapper.find(".total-cost-accordion").classes()).toContain(
      "total-cost-accordion--non-expandable",
    );
  });

  test("switches the period from the title without opening the accordion", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "12.50", yearly: "150.00" } } }),
    );
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-title-button-label").text()).toBe("monatliche");
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");

    await wrapper.find(".total-cost-title-button").trigger("click");
    await flushPromises();

    expect(wrapper.find(".v-expansion-panel").classes()).not.toContain("v-expansion-panel--active");
    expect(wrapper.find(".total-cost-title-button-label").text()).toBe("jährliche");
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("240,00 €");
    expect(wrapper.find(".total-cost-summary").exists()).toBe(true);
  });

  test("shows a single non-zero currency without ticker animation even if a 0.00 currency exists", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "0.00", yearly: "0.00" } } }),
    );
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-summary").text()).toBe("20,00 €");
    expect(wrapper.find(".total-cost-ticker").exists()).toBe(false);

    vi.advanceTimersByTime(10000);
    await flushPromises();
    expect(wrapper.find(".total-cost-summary").text()).toBe("20,00 €");
  });

  test("rotates through multiple non-zero currencies on an interval and updates dot indicators", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "12.50", yearly: "150.00" } } }),
    );
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-ticker").exists()).toBe(true);
    expect(wrapper.findAll(".total-cost-sizer")).toHaveLength(2);
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");
    expect(wrapper.findAll(".total-cost-dot")).toHaveLength(2);
    expect(wrapper.findAll(".total-cost-dot")[0]!.classes()).toContain("total-cost-dot--active");
    expect(wrapper.findAll(".total-cost-dot")[1]!.classes()).not.toContain("total-cost-dot--active");

    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("12,50 $");
    expect(wrapper.findAll(".total-cost-dot")[0]!.classes()).not.toContain("total-cost-dot--active");
    expect(wrapper.findAll(".total-cost-dot")[1]!.classes()).toContain("total-cost-dot--active");

    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");
  });

  test("pauses rotation while hovering or holding with touch and resumes on release", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "12.50", yearly: "150.00" } } }),
    );
    const wrapper = await mountOverview(repo);
    const tickerGroup = wrapper.find(".total-cost-ticker-group");

    // Hover pause
    vi.advanceTimersByTime(2000);
    await tickerGroup.trigger("mouseenter");
    expect(wrapper.find(".total-cost-ticker").classes()).toContain("total-cost-ticker--paused");

    vi.advanceTimersByTime(8000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");

    await tickerGroup.trigger("mouseleave");
    expect(wrapper.find(".total-cost-ticker").classes()).not.toContain("total-cost-ticker--paused");

    vi.advanceTimersByTime(2000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("12,50 $");

    // Touch hold pause
    await tickerGroup.trigger("touchstart");
    expect(wrapper.find(".total-cost-ticker").classes()).toContain("total-cost-ticker--paused");

    vi.advanceTimersByTime(8000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("12,50 $");

    await tickerGroup.trigger("touchend");
    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");
  });

  test("hides the header summary when expanded and displays all currencies in the breakdown", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "12.50", yearly: "150.00" }, GBP: { monthly: "0.00", yearly: "0.00" } } }),
    );
    const wrapper = await mountOverview(repo);

    expect(wrapper.find(".total-cost-summary").exists()).toBe(true);

    // Expand accordion
    await wrapper.find(".v-expansion-panel-title").trigger("click");
    await flushPromises();

    // Header only shows the title; summary is hidden
    expect(wrapper.find(".total-cost-title").text()).toBe("Gesamtkosten");
    expect(wrapper.find(".total-cost-summary").exists()).toBe(false);

    let breakdownText = wrapper.find(".total-cost-breakdown").text();
    expect(breakdownText).toContain("EUR");
    expect(breakdownText).toContain("20,00 €");
    expect(breakdownText).toContain("USD");
    expect(breakdownText).toContain("12,50 $");
    expect(breakdownText).toContain("GBP");
    expect(breakdownText).toContain("0,00 £");

    const periodButtons = wrapper.findAll(".total-cost-period-btn");
    expect(periodButtons.map((button) => button.text())).toEqual(["Monatlich", "Jährlich"]);
    expect(periodButtons[0]!.classes()).toContain("total-cost-period-btn--active");

    await periodButtons[1]!.trigger("click");
    await flushPromises();

    expect(periodButtons[1]!.classes()).toContain("total-cost-period-btn--active");
    expect(periodButtons[0]!.classes()).not.toContain("total-cost-period-btn--active");
    expect(wrapper.find(".v-expansion-panel").classes()).toContain("v-expansion-panel--active");
    expect(wrapper.find(".total-cost-title-button-label").text()).toBe("jährliche");

    breakdownText = wrapper.find(".total-cost-breakdown").text();
    expect(breakdownText).toContain("240,00 €");
    expect(breakdownText).toContain("150,00 $");
    expect(breakdownText).toContain("0,00 £");
  });

  test("resets the rotation cycle when the accordion is opened and closed repeatedly", async () => {
    const repo = createRepository(() =>
      Promise.resolve({ totals: { EUR: { monthly: "20.00", yearly: "240.00" }, USD: { monthly: "12.50", yearly: "150.00" } } }),
    );
    const wrapper = await mountOverview(repo);
    const title = wrapper.find(".v-expansion-panel-title");

    // Advance partway through the cycle, then open & close twice
    vi.advanceTimersByTime(2500);
    await title.trigger("click");
    await flushPromises();
    await title.trigger("click");
    await flushPromises();

    vi.advanceTimersByTime(2500);
    await title.trigger("click");
    await flushPromises();
    await title.trigger("click");
    await flushPromises();

    // After closing, a full 4000ms cycle should remain (in sync with the freshly mounted CSS animation)
    vi.advanceTimersByTime(3999);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("20,00 €");

    vi.advanceTimersByTime(1);
    await flushPromises();
    expect(wrapper.find(".total-cost-ticker-active").text()).toBe("12,50 $");
  });
});
