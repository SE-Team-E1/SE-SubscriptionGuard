from rest_framework import serializers
from .models import Subscription, Provider, Category
from decimal import Decimal


class PriceSerializer(serializers.Serializer):
  amount = serializers.DecimalField(max_digits=10, decimal_places=2, coerce_to_string=False)
  currency = serializers.ChoiceField(choices=["EUR", "USD", "GBP"])


class RenewalSerializer(serializers.Serializer):
  amount = serializers.IntegerField(min_value=1)
  unit = serializers.ChoiceField(choices=["days", "weeks", "months", "years"])

class ProviderSerializer(serializers.ModelSerializer):
  class Meta:
    model = Provider
    fields = ["id", "name"]


class CategorySerializer(serializers.ModelSerializer):
  class Meta:
    model = Category
    fields = ["id", "name", "icon"]

class SubscriptionSerializer(serializers.ModelSerializer):
  # Werden beim Anlegen vom Client gesetzt und dürfen danach nicht mehr geändert werden.
  # Eine geänderte id würde beim Speichern eine Kopie mit neuem Primärschlüssel anlegen.
  IMMUTABLE_FIELDS = ("id", "createdAt")

  price = PriceSerializer()
  renewal = RenewalSerializer()
  categoriesId = serializers.PrimaryKeyRelatedField(
    many=True,
    queryset=Category.objects.all(),
    source="categoryIds"
  )
  providerId = serializers.PrimaryKeyRelatedField(
    queryset=Provider.objects.all(),
  )
  createdAt = serializers.DateTimeField()
  bookingDate = serializers.DateField()
  # Pflichtfeld: leere oder nur aus Leerzeichen bestehende Namen werden abgelehnt
  name = serializers.CharField()


  class Meta:
    model = Subscription
    fields = [
      "id",
      "createdAt",
      "name",
      "providerId",
      "categoriesId",
      "price",
      "renewal",
      "bookingDate",
    ]

  def validate(self, attrs):
    attrs = super().validate(attrs)
    if self.instance is None:
      return attrs

    # Bei PUT/PATCH sind id und createdAt nur mit dem gespeicherten Wert erlaubt
    errors = {
      field: ["This field cannot be changed."]
      for field in self.IMMUTABLE_FIELDS
      if field in attrs and attrs[field] != getattr(self.instance, field)
    }
    if errors:
      raise serializers.ValidationError(errors)
    return attrs

  def create(self, validated_data):
    price_data = validated_data.pop("price")
    renewal_data = validated_data.pop("renewal")
    category_ids = validated_data.pop("categoryIds", [])
    provider = validated_data.pop("providerId")
    subscription = Subscription.objects.create(
      user=self.context["request"].user,  # aus dem Request-Kontext
      price=price_data["amount"],
      price_currency=price_data["currency"],
      renewal_amount=renewal_data["amount"],
      renewal_unit=renewal_data["unit"],
      providerId=provider,
      **validated_data
    )
    subscription.categoryIds.set(category_ids)
    return subscription


  def update(self, instance, validated_data):
    for field in self.IMMUTABLE_FIELDS:
      validated_data.pop(field, None)
    price_data = validated_data.pop("price", None)
    renewal_data = validated_data.pop("renewal", None)
    category_ids = validated_data.pop("categoryIds", None)
    provider = validated_data.pop("providerId", None)

    # Bei PATCH (partial=True) können verschachtelte Objekte unvollständig sein:
    # nur die mitgeschickten Unterfelder übernehmen, den Rest beibehalten.
    if price_data:
      currency = price_data.get("currency", instance.price_currency)
      amount = price_data.get("amount", instance.price.amount)
      instance.price = amount
      instance.price_currency = currency

    if provider:
      instance.providerId = provider

    if renewal_data:
      if "amount" in renewal_data:
        instance.renewal_amount = renewal_data["amount"]
      if "unit" in renewal_data:
        instance.renewal_unit = renewal_data["unit"]

    if category_ids is not None:
      instance.categoryIds.set(category_ids)

    for attr, value in validated_data.items():
      setattr(instance, attr, value)

    instance.save()
    return instance
