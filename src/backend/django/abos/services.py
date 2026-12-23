from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

from .models import AggregationPeriod, Limit, RenewalUnit, Subscription


# Anzahl Abrechnungsperioden pro Jahr je Einheit von renewal_unit
PERIODS_PER_YEAR: dict[str, Decimal] = {
  RenewalUnit.DAYS: Decimal(365),
  RenewalUnit.WEEKS: Decimal(52),
  RenewalUnit.MONTHS: Decimal(12),
  RenewalUnit.YEARS: Decimal(1),
}
CENT = Decimal("0.01")


def yearly_cost(subscription: Subscription) -> Decimal:
  """Normalize a subscription's price to its unrounded yearly cost."""
  # Altdaten ohne Abrechnungszyklus werden wie 1 Monat behandelt (Model-Default)
  renewal_amount = subscription.renewal_amount or 1
  renewal_unit = subscription.renewal_unit or RenewalUnit.MONTHS
  return subscription.price.amount * PERIODS_PER_YEAR[renewal_unit] / renewal_amount


def normalize_yearly_to_period(yearly_amount: Decimal, period: str) -> Decimal:
  """Convert an unrounded yearly cost to the requested aggregation period."""
  if period == AggregationPeriod.YEARLY:
    return yearly_amount
  if period == AggregationPeriod.MONTHLY:
    return yearly_amount / Decimal(12)
  raise ValueError(f"Unsupported period: {period}")


def round_amount(amount: Decimal) -> Decimal:
  """Round a monetary amount to two decimal places (ROUND_HALF_UP)."""
  return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def format_amount(amount: Decimal) -> str:
  """Format a monetary amount as a two-decimal string."""
  return format(round_amount(amount), "f")


@dataclass(frozen=True)
class LimitComparison:
  """Result of comparing a Limit against a user's subscriptions.

  `difference` is `limit - used`: positive when headroom remains, `0` when
  exactly reached, and negative when exceeded.
  """
  used: Decimal
  limit: Decimal
  excluded_by_category_count: int
  excluded_by_currency_count: int


def evaluate_limit(
  limit: Limit,
  subscriptions: Iterable[Subscription] | None = None,
) -> LimitComparison:
  """Compute usage and exclusion counts for a single Limit.

  Filters subscriptions to `limit.user` and `limit.categories` (empty means all
  categories). For currency units, sums matching-currency subscriptions using
  the same unrounded yearly normalization as `total_costs_view`, converts to
  `limit.period`, and rounds only the final sum. For `COUNT`, counts distinct
  category-matching subscriptions across all currencies.
  """
  if subscriptions is None:
    subscriptions = Subscription.objects.filter(user_id=limit.user_id).prefetch_related("categoryIds")

  limit_category_ids = {cat.id for cat in limit.categories.all()}

  excluded_by_category_count = 0
  excluded_by_currency_count = 0
  matched_count = 0
  yearly_sum = Decimal("0")
  seen_ids: set[str] = set()

  for sub in subscriptions:
    if sub.user_id != limit.user_id or sub.id in seen_ids:
      continue
    seen_ids.add(sub.id)

    if limit_category_ids:
      sub_category_ids = {cat.id for cat in sub.categoryIds.all()}
      if sub_category_ids.isdisjoint(limit_category_ids):
        excluded_by_category_count += 1
        continue

    if limit.unit == Limit.UNIT_COUNT:
      matched_count += 1
    elif str(sub.price_currency) == limit.unit:
      yearly_sum += yearly_cost(sub)
    else:
      excluded_by_currency_count += 1

  if limit.unit == Limit.UNIT_COUNT:
    used = Decimal(matched_count)
    limit_value = limit.quantity.to_integral_value()
  else:
    period_sum = normalize_yearly_to_period(yearly_sum, limit.period)
    used = round_amount(period_sum)
    limit_value = limit.quantity

  return LimitComparison(
    used=used,
    limit=limit_value,
    excluded_by_category_count=excluded_by_category_count,
    excluded_by_currency_count=excluded_by_currency_count,
  )
