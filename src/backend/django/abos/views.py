from rest_framework import viewsets, status, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Subscription, Provider, Category
from .serializers import SubscriptionSerializer, ProviderSerializer, CategorySerializer
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, inline_serializer
class SubscriptionViewSet(viewsets.ModelViewSet):
  serializer_class = SubscriptionSerializer
  permission_classes = [IsAuthenticated]

  def get_queryset(self):
    # Nutzer sieht nur seine eigenen Subscriptions
    return Subscription.objects.filter(user_id=self.request.user.id)

  @extend_schema(
    summary="Count the subscriptions of the logged-in user",
    responses={
      200: inline_serializer(
        name="SubscriptionCountResponse",
        fields={"count": serializers.IntegerField()},
      ),
    },
  )
  @action(detail=False, methods=["get"], url_path="count")
  def count(self, request):
    # Same queryset and filters as the list, so the count matches the list
    count = self.filter_queryset(self.get_queryset()).count()
    return Response({"count": count})

class ProviderViewSet(viewsets.ModelViewSet):
    queryset = Provider.objects.all()
    serializer_class = ProviderSerializer
    permission_classes = [IsAuthenticated]


class CategoryViewSet(viewsets.ModelViewSet):
  queryset = Category.objects.all()
  serializer_class = CategorySerializer
  permission_classes = [IsAuthenticated]
