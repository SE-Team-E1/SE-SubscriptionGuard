from decimal import Decimal

from django.db.models import Sum
from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiExample
from rest_framework import viewsets, status, serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import Subscription, Provider, Category
from .serializers import SubscriptionSerializer, ProviderSerializer, CategorySerializer


@extend_schema(
  summary="Total costs of the user's subscriptions",
  description=(
    "Sums the prices of all subscriptions of the authenticated user, grouped by currency. "
    "Amounts are decimal strings with two decimal places."
  ),
  responses={
    200: inline_serializer(
      name="TotalCostsResponse",
      fields={
        "totals": serializers.DictField(child=serializers.CharField()),
      },
    ),
  },
  examples=[
    OpenApiExample(
      "Totals per currency",
      value={"totals": {"EUR": "20.00", "USD": "12.50"}},
      response_only=True,
    ),
  ],
)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def total_costs_view(request):
  totals = (
    Subscription.objects
    .filter(user=request.user)
    .values("price_currency")
    .annotate(total=Sum("price"))
  )

  return Response({
    "totals": {
      entry["price_currency"]: format(entry["total"].quantize(Decimal("0.01")), "f")
      for entry in totals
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
