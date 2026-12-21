from collections import defaultdict
from decimal import Decimal

from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiExample
from rest_framework import viewsets, status, serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import Subscription, Provider, Category
from .serializers import SubscriptionSerializer, ProviderSerializer, CategorySerializer
from .services import format_amount, yearly_cost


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
    yearly_totals[str(subscription.price_currency)] += yearly_cost(subscription)

  return Response({
    "totals": {
      currency: {
        "monthly": format_amount(yearly / 12),
        "yearly": format_amount(yearly),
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
