from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiExample
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from .models import AggregationPeriod, Category, Limit, Provider, Subscription
from .serializers import (
  CategorySerializer,
  LimitSerializer,
  LimitWithUsageSerializer,
  ProviderSerializer,
  SubscriptionSerializer,
)
from .services import format_amount, normalize_yearly_to_period, yearly_cost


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
              AggregationPeriod.MONTHLY.value: serializers.CharField(),
              AggregationPeriod.YEARLY.value: serializers.CharField(),
            },
          ),
        ),
      },
    ),
  },
  examples=[
    OpenApiExample(
      "Totals per currency",
      value={"totals": {"EUR": {
        AggregationPeriod.MONTHLY.value: "20.00",
        AggregationPeriod.YEARLY.value: "240.00",
      }}},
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
        AggregationPeriod.MONTHLY.value: format_amount(normalize_yearly_to_period(yearly, AggregationPeriod.MONTHLY)),
        AggregationPeriod.YEARLY.value: format_amount(normalize_yearly_to_period(yearly, AggregationPeriod.YEARLY)),
      }
      for currency, yearly in yearly_totals.items()
    }
  })


class LimitViewSet(
  mixins.CreateModelMixin,
  mixins.ListModelMixin,
  mixins.UpdateModelMixin,
  mixins.DestroyModelMixin,
  viewsets.GenericViewSet,
):
  serializer_class = LimitWithUsageSerializer
  permission_classes = [IsAuthenticated]
  http_method_names = ["get", "post", "patch", "delete", "head", "options"]
  lookup_field = "client_id"
  lookup_url_kwarg = "id"

  def get_queryset(self):
    return (
      Limit.objects.filter(user_id=self.request.user.pk)
      .order_by("createdAt", "client_id")
      .prefetch_related("categories")
    )

  def get_serializer_context(self):
    context = super().get_serializer_context()
    if self.action == "list":
      context["subscriptions"] = Subscription.objects.filter(
        user_id=self.request.user.pk,
      ).prefetch_related("categoryIds")
    return context

  @extend_schema(request=LimitSerializer, responses={201: LimitWithUsageSerializer})
  @transaction.atomic
  def create(self, request, *args, **kwargs):
    return super().create(request, *args, **kwargs)

  @extend_schema(request=LimitSerializer, responses={200: LimitWithUsageSerializer})
  @transaction.atomic
  def partial_update(self, request, *args, **kwargs):
    return super().partial_update(request, *args, **kwargs)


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

  def get_permissions(self):
    if self.action in {"update", "partial_update", "destroy"}:
      return [IsAdminUser()]
    return super().get_permissions()
