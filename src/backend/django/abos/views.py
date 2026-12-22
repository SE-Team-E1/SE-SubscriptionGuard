from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP

from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiExample
from rest_framework import viewsets, status, serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import Subscription, Provider, Category
from .serializers import SubscriptionSerializer, ProviderSerializer, CategorySerializer


# Anzahl Abrechnungsperioden pro Jahr je Einheit von renewal_unit
PERIODS_PER_YEAR = {
  "days": Decimal(365),
  "weeks": Decimal(52),
  "months": Decimal(12),
  "years": Decimal(1),
}
CENT = Decimal("0.01")


def _yearly_cost(subscription):
  # Altdaten ohne Abrechnungszyklus werden wie 1 Monat behandelt (Model-Default)
  renewal_amount = subscription.renewal_amount or 1
  renewal_unit = subscription.renewal_unit or "months"
  return subscription.price.amount * PERIODS_PER_YEAR[renewal_unit] / renewal_amount


def _format_amount(amount):
  return format(amount.quantize(CENT, rounding=ROUND_HALF_UP), "f")


@extend_schema(
  summary="Monthly and yearly total costs of the user's subscriptions",
  description=(
    "Converts the price of every subscription of the authenticated user to a yearly cost "
    "based on its renewal interval (days: 365, weeks: 52, months: 12, years: 1 per year), "
    "sums these per currency and derives the monthly cost as yearly / 12. "
    "Amounts are decimal strings with two decimal places; only the sums are rounded."
  ),
  responses={
    200: inline_serializer(
      name="TotalCostsResponse",
      fields={
        "totals": serializers.DictField(
          child=inline_serializer(
            name="TotalCostsPerCurrency",
            fields={
              "monthly": serializers.CharField(),
              "yearly": serializers.CharField(),
            },
          ),
        ),
      },
    ),
  },
  examples=[
    OpenApiExample(
      "Totals per currency",
      value={"totals": {"EUR": {"monthly": "20.00", "yearly": "240.00"}}},
      response_only=True,
    ),
  ],
)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def total_costs_view(request):
  yearly_totals = defaultdict(Decimal)
  for subscription in Subscription.objects.filter(user=request.user):
    yearly_totals[str(subscription.price_currency)] += _yearly_cost(subscription)

  return Response({
    "totals": {
      currency: {
        "monthly": _format_amount(yearly / 12),
        "yearly": _format_amount(yearly),
      }
      for currency, yearly in yearly_totals.items()
    }
  })


class SubscriptionViewSet(viewsets.ModelViewSet):
  serializer_class = SubscriptionSerializer
  permission_classes = [IsAuthenticated]

  def get_queryset(self):
    # Nutzer sieht nur seine eigenen Subscriptions
    return Subscription.objects.filter(user_id=self.request.user.id)

class ProviderViewSet(viewsets.ModelViewSet):
    queryset = Provider.objects.all()
    serializer_class = ProviderSerializer
    permission_classes = [IsAuthenticated]


class CategoryViewSet(viewsets.ModelViewSet):
  queryset = Category.objects.all()
  serializer_class = CategorySerializer
  permission_classes = [IsAuthenticated]
