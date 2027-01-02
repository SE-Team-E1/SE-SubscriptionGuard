from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from .models import AggregationPeriod, Category, Currency, Limit, Provider, RenewalUnit, Subscription
from .services import evaluate_limit
from decimal import Decimal

_UNSET = object()


class PriceSerializer(serializers.Serializer):
  amount = serializers.DecimalField(max_digits=10, decimal_places=2, coerce_to_string=False)
  currency = serializers.ChoiceField(choices=Currency.choices)


class RenewalSerializer(serializers.Serializer):
  amount = serializers.IntegerField(min_value=1)
  unit = serializers.ChoiceField(choices=RenewalUnit.choices)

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


class LimitCategoriesField(serializers.ManyRelatedField):
  def to_internal_value(self, data):
    if not isinstance(data, list):
      self.fail("not_a_list", input_type=type(data).__name__)
    return super().to_internal_value(data)


class LimitSerializer(serializers.ModelSerializer):
  id = serializers.CharField(source="client_id")
  createdAt = serializers.DateTimeField()
  unit = serializers.ChoiceField(choices=Limit.UNIT_CHOICES)
  quantity = serializers.DecimalField(
    max_digits=10,
    decimal_places=2,
    min_value=Decimal("0.01"),
    coerce_to_string=False,
  )
  period = serializers.ChoiceField(choices=AggregationPeriod.choices)
  categoriesId = LimitCategoriesField(
    child_relation=serializers.PrimaryKeyRelatedField(queryset=Category.objects.all()),
    source="categories",
    allow_null=True,
    allow_empty=False,
  )

  class Meta:
    model = Limit
    fields = [
      "id",
      "createdAt",
      "unit",
      "quantity",
      "period",
      "categoriesId",
    ]

  def validate_id(self, value):
    if self.instance is not None:
      if value != self.instance.client_id:
        raise serializers.ValidationError("The limit ID cannot be changed.")
    elif Limit.objects.filter(user=self.context["request"].user, client_id=value).exists():
      raise serializers.ValidationError("A limit with this ID already exists for this user.")
    return value

  def validate_createdAt(self, value):
    if self.instance is not None and value != self.instance.createdAt:
      raise serializers.ValidationError("The creation timestamp cannot be changed.")
    return value

  """
  Validates the categoriesId field so its either null or contains at least one category ID in the list.
  The state of an empty category list is invalid, because a limit just works when categories are set as filter
  or no filter criteria is given, then null/none is the correct value. 
  """
  def validate_categoriesId(self, value):
    if value is not None and len(value) == 0:
      raise serializers.ValidationError(
        "categoriesId must be null for all categories or contain at least one category ID."
      )
    return value

  """
  Validates the quantity is a whole number when unit equals COUNT.
  """
  def validate(self, attrs):
    unit = attrs.get("unit", self.instance.unit if self.instance else None)
    quantity = attrs.get("quantity", self.instance.quantity if self.instance else None)

    if unit == Limit.UNIT_COUNT and quantity is not None:
      if quantity != quantity.to_integral_value():
        raise serializers.ValidationError({
          "quantity": "Quantity must be a whole number when unit is COUNT.",
        })

    return attrs

  """
  Converts the quantity to an integer when unit equals COUNT.
  Converts the categoriesId to None if it is an empty list.
  """
  def to_representation(self, instance):
    data = super().to_representation(instance)
    if not data["categoriesId"]:
      data["categoriesId"] = None
    if instance.unit == Limit.UNIT_COUNT and data["quantity"] is not None:
      data["quantity"] = int(instance.quantity)
    return data

  def create(self, validated_data):
    categories = validated_data.pop("categories", None)
    limit = Limit.objects.create(
      user=self.context["request"].user,
      **validated_data,
    )
    if categories is not None:
      limit.categories.set(categories)
    return limit

  def update(self, instance, validated_data):
    categories = validated_data.pop("categories", _UNSET)

    for attr, value in validated_data.items():
      setattr(instance, attr, value)

    instance.save()

    if categories is None:
      instance.categories.clear()
    elif categories is not _UNSET:
      instance.categories.set(categories)

    return instance


class LimitUsageSerializer(serializers.Serializer):
  used = serializers.DecimalField(max_digits=None, decimal_places=2, coerce_to_string=False)
  excludedByCategoryCount = serializers.IntegerField()
  excludedByCurrencyCount = serializers.IntegerField()


class LimitWithUsageSerializer(LimitSerializer):
  usage = serializers.SerializerMethodField()

  class Meta(LimitSerializer.Meta):
    fields = [*LimitSerializer.Meta.fields, "usage"]

  @extend_schema_field(LimitUsageSerializer)
  def get_usage(self, instance: Limit):
    comparison = evaluate_limit(instance, subscriptions=self.context.get("subscriptions"))
    return LimitUsageSerializer({
      "used": comparison.used,
      "excludedByCategoryCount": comparison.excluded_by_category_count,
      "excludedByCurrencyCount": comparison.excluded_by_currency_count,
    }).data
