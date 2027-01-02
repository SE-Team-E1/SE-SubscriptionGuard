from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.renderers import JSONRenderer
from rest_framework import status
from unittest.mock import patch
from decimal import Decimal
import json
from .models import AggregationPeriod, Category, Limit, Provider, RenewalUnit, Subscription
from .serializers import SubscriptionSerializer, LimitSerializer
from .services import LimitComparison, evaluate_limit
import datetime

User = get_user_model()


class SubscriptionSerializerTest(TestCase):

    def setUp(self):
        self.user = User.objects.create_user(username="testuser", password="testpass")
        self.provider = Provider.objects.create(id="provider-1", name="Netflix")
        self.category = Category.objects.create(id="cat-1", name="Streaming", icon="🎬")
        self.factory = APIRequestFactory()

        self.valid_data = {
            "id": "sub-1",
            "createdAt": "2024-01-01T00:00:00Z",
            "name": "Netflix Abo",
            "providerId": "provider-1",
            "categoriesId": ["cat-1"],
            "price": {"amount": 9.99, "currency": "EUR"},
            "renewal": {"amount": 1, "unit": "months"},
            "bookingDate": "2024-01-15",
        }

    def _get_request(self):
        request = self.factory.post("/")
        request.user = self.user
        return request

    # -------------------------
    # Validierung
    # -------------------------

    def test_valid_data_is_valid(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertTrue(is_valid, serializer.errors)

    def test_accepts_each_renewal_unit(self):
        for unit in RenewalUnit.values:
            with self.subTest(unit=unit):
                serializer = SubscriptionSerializer(data={
                    **self.valid_data,
                    "renewal": {"amount": 1, "unit": unit},
                })
                self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_invalid_currency_fails(self):
        # Arrange
        data = {**self.valid_data, "price": {"amount": 9.99, "currency": "CHF"}}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("price", serializer.errors)

    def test_invalid_renewal_unit_fails(self):
        # Arrange
        data = {**self.valid_data, "renewal": {"amount": 1, "unit": "quarters"}}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("renewal", serializer.errors)

    def test_missing_price_amount_fails(self):
        # Arrange
        data = {**self.valid_data, "price": {"currency": "EUR"}}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("price", serializer.errors)

    def test_nonexistent_provider_fails(self):
        # Arrange
        data = {**self.valid_data, "providerId": "nicht-vorhanden"}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("providerId", serializer.errors)

    def test_nonexistent_category_fails(self):
        # Arrange
        data = {**self.valid_data, "categoriesId": ["nicht-vorhanden"]}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("categoriesId", serializer.errors)

    def test_missing_name_fails(self):
        # Arrange
        data = {k: v for k, v in self.valid_data.items() if k != "name"}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("name", serializer.errors)

    def test_empty_name_fails(self):
        # Arrange
        data = {**self.valid_data, "name": ""}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("name", serializer.errors)

    def test_whitespace_name_fails(self):
        # Arrange
        data = {**self.valid_data, "name": "   "}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("name", serializer.errors)

    def test_renewal_amount_must_be_positive(self):
        # Arrange
        data = {**self.valid_data, "renewal": {"amount": 0, "unit": "months"}}
        serializer = SubscriptionSerializer(data=data, context={"request": self._get_request()})

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("renewal", serializer.errors)

    # -------------------------
    # Create
    # -------------------------

    def test_create_sets_user_from_request(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(subscription.user, self.user)

    def test_create_sets_price_correctly(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(float(subscription.price.amount), 9.99)
        self.assertEqual(str(subscription.price_currency), "EUR")

    def test_price_amount_is_serialized_as_number(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()

        # Act
        rendered_data = json.loads(JSONRenderer().render(serializer.data))

        # Assert
        self.assertIsInstance(rendered_data["price"]["amount"], (int, float))

    def test_create_sets_provider_correctly(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(subscription.providerId, self.provider)

    def test_create_sets_categories_correctly(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertIn(self.category, subscription.categoryIds.all())

    def test_create_sets_renewal_correctly(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(subscription.renewal_amount, 1)
        self.assertEqual(subscription.renewal_unit, "months")

    def test_created_subscription_serializes_renewal(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(serializer.instance, subscription)
        self.assertEqual(serializer.data["renewal"], {"amount": 1, "unit": "months"})

    # -------------------------
    # Update
    # -------------------------

    def test_update_price(self):
        # Arrange
        subscription = Subscription.objects.create(
            id="sub-2",
            createdAt="2024-01-01T00:00:00Z",
            name="Alt",
            providerId=self.provider,
            price=9.99,
            price_currency="EUR",
            renewal_amount=1,
            renewal_unit="months",
            bookingDate="2024-01-15",
            user=self.user,
        )
        subscription.refresh_from_db()
        data = {**self.valid_data, "id": "sub-2", "price": {"amount": 14.99, "currency": "USD"}}
        serializer = SubscriptionSerializer(
            subscription,
            data=data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        updated = serializer.save()

        # Assert
        self.assertEqual(float(updated.price.amount), 14.99)
        self.assertEqual(str(updated.price_currency), "USD")

    def test_update_does_not_change_user(self):
        # Arrange
        other_user = User.objects.create_user(username="other", password="pass")
        subscription = Subscription.objects.create(
            id="sub-3",
            createdAt="2024-01-01T00:00:00Z",
            name="Alt",
            providerId=self.provider,
            price=9.99,
            price_currency="EUR",
            renewal_amount=1,
            renewal_unit="months",
            bookingDate="2024-01-15",
            user=self.user,
        )
        subscription.refresh_from_db()
        serializer = SubscriptionSerializer(
            subscription,
            data={**self.valid_data, "id": "sub-3"},
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        updated = serializer.save()

        # Assert
        self.assertEqual(updated.user, self.user)  # user bleibt gleich

    # -------------------------
    # Partial Update (PATCH)
    # -------------------------

    def _create_subscription(self):
        return Subscription.objects.create(
            id="sub-patch",
            createdAt="2024-01-01T00:00:00Z",
            name="Alt",
            providerId=self.provider,
            price=9.99,
            price_currency="EUR",
            renewal_amount=1,
            renewal_unit="months",
            bookingDate="2024-01-15",
            user=self.user,
        )

    def _patch(self, subscription, data):
        serializer = SubscriptionSerializer(
            subscription,
            data=data,
            partial=True,
            context={"request": self._get_request()}
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        updated = serializer.save()
        updated.refresh_from_db()
        return updated

    def test_patch_price_amount_only_keeps_currency(self):
        # Arrange
        subscription = self._create_subscription()

        # Act
        updated = self._patch(subscription, {"price": {"amount": 4.50}})

        # Assert
        self.assertEqual(float(updated.price.amount), 4.50)
        self.assertEqual(str(updated.price_currency), "EUR")

    def test_patch_price_currency_only_keeps_amount(self):
        # Arrange
        subscription = self._create_subscription()

        # Act
        updated = self._patch(subscription, {"price": {"currency": "USD"}})

        # Assert
        self.assertEqual(float(updated.price.amount), 9.99)
        self.assertEqual(str(updated.price_currency), "USD")

    def test_patch_renewal_amount_only_keeps_unit(self):
        # Arrange
        subscription = self._create_subscription()

        # Act
        updated = self._patch(subscription, {"renewal": {"amount": 3}})

        # Assert
        self.assertEqual(updated.renewal_amount, 3)
        self.assertEqual(updated.renewal_unit, "months")

    def test_patch_renewal_unit_only_keeps_amount(self):
        # Arrange
        subscription = self._create_subscription()

        # Act
        updated = self._patch(subscription, {"renewal": {"unit": "years"}})

        # Assert
        self.assertEqual(updated.renewal_amount, 1)
        self.assertEqual(updated.renewal_unit, "years")

    def test_patch_without_name_keeps_name(self):
        # Arrange
        subscription = self._create_subscription()

        # Act
        updated = self._patch(subscription, {"bookingDate": "2024-02-01"})

        # Assert
        self.assertEqual(updated.name, "Alt")

    def test_patch_empty_name_fails(self):
        # Arrange
        serializer = SubscriptionSerializer(
            self._create_subscription(),
            data={"name": ""},
            partial=True,
            context={"request": self._get_request()}
        )

        # Act
        is_valid = serializer.is_valid()

        # Assert
        self.assertFalse(is_valid)
        self.assertIn("name", serializer.errors)


    # -------------------------
    # Gesperrte Felder (id, createdAt)
    # -------------------------

    def test_create_accepts_id_and_created_at(self):
        # Arrange
        serializer = SubscriptionSerializer(
            data=self.valid_data,
            context={"request": self._get_request()}
        )

        # Act
        self.assertTrue(serializer.is_valid(), serializer.errors)
        subscription = serializer.save()

        # Assert
        self.assertEqual(subscription.id, "sub-1")
        self.assertEqual(subscription.createdAt.isoformat(), "2024-01-01T00:00:00+00:00")

class TotalCostsViewTest(TestCase):

    URL = "/api/subscriptions/total-costs/"

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="total-costs-user", password="test-password")
        self.other_user = User.objects.create_user(username="other-total-costs-user", password="test-password")
        self.provider = Provider.objects.create(id="total-costs-provider", name="Provider")
        self.category = Category.objects.create(id="total-costs-category", name="Category", icon="icon")

    def _create_subscription(self, subscription_id, user, amount, currency="EUR",
                             renewal_amount=1, renewal_unit=RenewalUnit.MONTHS):
        subscription = Subscription.objects.create(
            id=subscription_id,
            createdAt="2024-01-01T00:00:00Z",
            name=subscription_id,
            providerId=self.provider,
            price=amount,
            price_currency=currency,
            renewal_amount=renewal_amount,
            renewal_unit=renewal_unit,
            bookingDate="2024-01-15",
            user=user,
        )
        subscription.categoryIds.add(self.category)
        return subscription

    def test_requires_authentication(self):
        # Arrange: Client ist nicht authentifiziert (siehe setUp)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_returns_empty_totals_without_subscriptions(self):
        # Arrange
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"totals": {}})

    def test_monthly_subscription(self):
        # Arrange
        self._create_subscription("monthly", self.user, "9.99")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "9.99", AggregationPeriod.YEARLY: "119.88",
        }}})

    def test_yearly_subscription(self):
        # Arrange
        self._create_subscription("yearly", self.user, "120.00", renewal_unit=RenewalUnit.YEARS)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "10.00", AggregationPeriod.YEARLY: "120.00",
        }}})

    def test_weekly_subscription(self):
        # Arrange
        self._create_subscription("weekly", self.user, "10.00", renewal_unit=RenewalUnit.WEEKS)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert: 52 Wochen pro Jahr
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "43.33", AggregationPeriod.YEARLY: "520.00",
        }}})

    def test_daily_subscription(self):
        # Arrange
        self._create_subscription("daily", self.user, "1.00", renewal_unit=RenewalUnit.DAYS)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert: 365 Tage pro Jahr
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "30.42", AggregationPeriod.YEARLY: "365.00",
        }}})

    def test_renewal_amount_divides_cost(self):
        # Arrange: Abrechnung alle 3 Monate
        self._create_subscription("quarterly", self.user, "30.00", renewal_amount=3)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "10.00", AggregationPeriod.YEARLY: "120.00",
        }}})

    def test_sums_different_renewal_intervals(self):
        # Arrange
        self._create_subscription("monthly", self.user, "10.00")
        self._create_subscription("yearly", self.user, "120.00", renewal_unit=RenewalUnit.YEARS)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "20.00", AggregationPeriod.YEARLY: "240.00",
        }}})

    def test_rounds_only_the_sum(self):
        # Arrange: je 173,333... € pro Jahr; einzeln gerundet wären es 346,66 €
        self._create_subscription("first", self.user, "10.00", renewal_amount=3, renewal_unit=RenewalUnit.WEEKS)
        self._create_subscription("second", self.user, "10.00", renewal_amount=3, renewal_unit=RenewalUnit.WEEKS)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "28.89", AggregationPeriod.YEARLY: "346.67",
        }}})

    def test_subscription_without_renewal_counts_as_monthly(self):
        # Arrange: Altdaten ohne Abrechnungszyklus
        self._create_subscription("legacy", self.user, "5.00", renewal_amount=None, renewal_unit="")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "5.00", AggregationPeriod.YEARLY: "60.00",
        }}})

    def test_sums_subscriptions_by_currency(self):
        # Arrange
        self._create_subscription("eur-one", self.user, "9.99", "EUR")
        self._create_subscription("eur-two", self.user, "10.01", "EUR")
        self._create_subscription("usd-one", self.user, "12.50", "USD")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {
            "totals": {
                "EUR": {AggregationPeriod.MONTHLY: "20.00", AggregationPeriod.YEARLY: "240.00"},
                "USD": {AggregationPeriod.MONTHLY: "12.50", AggregationPeriod.YEARLY: "150.00"},
            }
        })

    def test_total_costs_json_contract(self):
        self._create_subscription("contract-example", self.user, "10.00")
        self.client.force_authenticate(user=self.user)

        response = self.client.get(self.URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {
            "totals": {"EUR": {"monthly": "10.00", "yearly": "120.00"}},
        })

    def test_excludes_other_users_subscriptions(self):
        # Arrange
        self._create_subscription("own-subscription", self.user, "9.99", "EUR")
        self._create_subscription("other-subscription", self.other_user, "100.00", "EUR")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"totals": {"EUR": {
            AggregationPeriod.MONTHLY: "9.99", AggregationPeriod.YEARLY: "119.88",
        }}})


class LimitModelTest(TestCase):

    def setUp(self):
        self.user = User.objects.create_user(username="limit-model-user", password="test-password")
        self.cat_streaming = Category.objects.create(id="limit-cat-1", name="Streaming", icon="🎬")
        self.cat_music = Category.objects.create(id="limit-cat-2", name="Music", icon="🎵")
        self.created_at = datetime.datetime(2026, 12, 21, 9, 30, tzinfo=datetime.timezone.utc)

    def _create_limit(
        self, limit_id, unit="EUR", quantity=Decimal("40.00"),
        period=AggregationPeriod.MONTHLY, categories=None,
    ):
        limit = Limit.objects.create(
            client_id=limit_id,
            user=self.user,
            createdAt=self.created_at,
            unit=unit,
            quantity=quantity,
            period=period,
        )
        if categories:
            limit.categories.set(categories)
        return limit

    def test_quantity_zero_violates_db_constraint(self):
        with self.assertRaises(IntegrityError):
            self._create_limit("limit-zero", quantity=Decimal("0.00"))

    def test_negative_quantity_violates_db_constraint(self):
        with self.assertRaises(IntegrityError):
            self._create_limit("limit-neg", quantity=Decimal("-5.00"))

    def test_duplicate_client_id_for_same_user_violates_db_constraint(self):
        self._create_limit("repeated")
        with self.assertRaises(IntegrityError):
            self._create_limit("repeated")

    def test_count_unit_with_decimal_quantity_fails_full_clean(self):
        limit = Limit(
            client_id="limit-frac-count",
            user=self.user,
            createdAt=self.created_at,
            unit=Limit.UNIT_COUNT,
            quantity=Decimal("2.50"),
            period=AggregationPeriod.MONTHLY,
        )
        with self.assertRaises(ValidationError) as ctx:
            limit.full_clean()
        self.assertIn("quantity", ctx.exception.message_dict)

    def test_count_unit_with_whole_quantity_passes_full_clean(self):
        limit = Limit(
            client_id="limit-whole-count",
            user=self.user,
            createdAt=self.created_at,
            unit=Limit.UNIT_COUNT,
            quantity=Decimal("3.00"),
            period=AggregationPeriod.YEARLY,
        )
        limit.full_clean()

    def test_deleting_only_linked_category_deletes_limit(self):
        limit = self._create_limit("limit-single-cat", categories=[self.cat_streaming])

        self.cat_streaming.delete()

        self.assertFalse(Limit.objects.filter(id=limit.id).exists())

    def test_deleting_one_of_multiple_linked_categories_keeps_limit(self):
        limit = self._create_limit(
            "limit-multi-cat",
            categories=[self.cat_streaming, self.cat_music],
        )

        self.cat_music.delete()

        self.assertTrue(Limit.objects.filter(id=limit.id).exists())
        self.assertEqual(list(limit.categories.values_list("id", flat=True)), [self.cat_streaming.id])

    def test_bulk_deleting_all_linked_categories_deletes_limit(self):
        limit = self._create_limit(
            "limit-bulk-cat",
            categories=[self.cat_streaming, self.cat_music],
        )

        Category.objects.filter(id__in=[self.cat_streaming.id, self.cat_music.id]).delete()

        self.assertFalse(Limit.objects.filter(id=limit.id).exists())

    def test_deleting_category_does_not_delete_all_categories_limit(self):
        limit = self._create_limit("limit-all-cats", categories=None)

        self.cat_streaming.delete()

        self.assertTrue(Limit.objects.filter(id=limit.id).exists())
        self.assertEqual(limit.categories.count(), 0)


class LimitSerializerTest(TestCase):

    def setUp(self):
        self.user = User.objects.create_user(username="limit-ser-user", password="test-password")
        self.cat_streaming = Category.objects.create(id="ser-cat-1", name="Streaming", icon="🎬")
        self.cat_music = Category.objects.create(id="ser-cat-2", name="Music", icon="🎵")
        self.factory = APIRequestFactory()
        self.valid_data = {
            "id": "limit-1",
            "createdAt": "2026-12-21T09:30:00Z",
            "unit": "EUR",
            "quantity": 40.50,
            "period": AggregationPeriod.MONTHLY,
            "categoriesId": ["ser-cat-1"],
        }

    def _get_request(self):
        request = self.factory.post("/")
        request.user = self.user
        return request

    def test_valid_currency_limit_with_categories(self):
        for period in AggregationPeriod.values:
            with self.subTest(period=period):
                serializer = LimitSerializer(
                    data={**self.valid_data, "period": period},
                    context={"request": self._get_request()},
                )
                self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_valid_count_limit_with_null_categories(self):
        data = {**self.valid_data, "unit": "COUNT", "quantity": 5, "categoriesId": None}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_empty_categories_list_is_rejected(self):
        data = {**self.valid_data, "categoriesId": []}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertFalse(serializer.is_valid())
        self.assertIn("categoriesId", serializer.errors)

    def test_missing_categories_id_on_create_is_rejected(self):
        data = {k: v for k, v in self.valid_data.items() if k != "categoriesId"}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertFalse(serializer.is_valid())
        self.assertIn("categoriesId", serializer.errors)

    def test_nonexistent_category_id_is_rejected(self):
        data = {**self.valid_data, "categoriesId": ["does-not-exist"]}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertFalse(serializer.is_valid())
        self.assertIn("categoriesId", serializer.errors)

    def test_zero_and_negative_quantity_are_rejected(self):
        for bad_qty in (0, -10, -0.01):
            data = {**self.valid_data, "quantity": bad_qty}
            serializer = LimitSerializer(data=data, context={"request": self._get_request()})
            self.assertFalse(serializer.is_valid(), f"Expected {bad_qty} to fail")
            self.assertIn("quantity", serializer.errors)

    def test_count_unit_rejects_fractional_quantity(self):
        data = {**self.valid_data, "unit": "COUNT", "quantity": 2.5}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertFalse(serializer.is_valid())
        self.assertIn("quantity", serializer.errors)

    def test_invalid_unit_and_invalid_period_are_rejected(self):
        bad_unit = LimitSerializer(
            data={**self.valid_data, "unit": "CHF"},
            context={"request": self._get_request()},
        )
        self.assertFalse(bad_unit.is_valid())
        self.assertIn("unit", bad_unit.errors)

        bad_period = LimitSerializer(
            data={**self.valid_data, "period": "weekly"},
            context={"request": self._get_request()},
        )
        self.assertFalse(bad_period.is_valid())
        self.assertIn("period", bad_period.errors)

    def test_create_assigns_request_user_and_categories(self):
        serializer = LimitSerializer(data=self.valid_data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        self.assertEqual(limit.user, self.user)
        self.assertEqual(limit.client_id, self.valid_data["id"])
        self.assertEqual(serializer.data["id"], self.valid_data["id"])
        self.assertEqual(list(limit.categories.values_list("id", flat=True)), ["ser-cat-1"])
        self.assertEqual(serializer.data["categoriesId"], ["ser-cat-1"])

    def test_same_client_id_is_allowed_for_different_users(self):
        request = self._get_request()
        serializer = LimitSerializer(data=self.valid_data, context={"request": request})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        first = serializer.save()

        duplicate = LimitSerializer(data=self.valid_data, context={"request": request})
        self.assertFalse(duplicate.is_valid())
        self.assertIn("id", duplicate.errors)

        request.user = User.objects.create_user(username="other-limit-owner")
        serializer = LimitSerializer(
            data={**self.valid_data, "categoriesId": None}, context={"request": request},
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        second = serializer.save()
        self.assertNotEqual(first.pk, second.pk)
        self.assertEqual(first.client_id, second.client_id)

        self.cat_streaming.delete()
        self.assertFalse(Limit.objects.filter(pk=first.pk).exists())
        self.assertTrue(Limit.objects.filter(pk=second.pk).exists())

    def test_create_with_null_categories_serializes_as_null_and_count_as_int(self):
        data = {**self.valid_data, "id": "limit-count", "unit": "COUNT", "quantity": 5, "categoriesId": None}
        serializer = LimitSerializer(data=data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        self.assertEqual(limit.categories.count(), 0)
        self.assertIsNone(serializer.data["categoriesId"])
        self.assertEqual(serializer.data["quantity"], 5)
        self.assertIsInstance(serializer.data["quantity"], int)

    def test_patch_categories_to_null_clears_links_and_keeps_limit(self):
        serializer = LimitSerializer(data=self.valid_data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        patch_serializer = LimitSerializer(
            limit,
            data={"categoriesId": None},
            partial=True,
            context={"request": self._get_request()},
        )
        self.assertTrue(patch_serializer.is_valid(), patch_serializer.errors)
        updated = patch_serializer.save()

        self.assertTrue(Limit.objects.filter(id=limit.id).exists())
        self.assertEqual(updated.categories.count(), 0)
        self.assertIsNone(patch_serializer.data["categoriesId"])

    def test_patch_without_categories_preserves_existing_categories(self):
        serializer = LimitSerializer(data=self.valid_data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        patch_serializer = LimitSerializer(
            limit,
            data={"quantity": 75.00},
            partial=True,
            context={"request": self._get_request()},
        )
        self.assertTrue(patch_serializer.is_valid(), patch_serializer.errors)
        updated = patch_serializer.save()

        self.assertEqual(updated.quantity, Decimal("75.00"))
        self.assertEqual(list(updated.categories.values_list("id", flat=True)), ["ser-cat-1"])

    def test_patch_categories_to_empty_list_is_rejected(self):
        serializer = LimitSerializer(data=self.valid_data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        patch_serializer = LimitSerializer(
            limit,
            data={"categoriesId": []},
            partial=True,
            context={"request": self._get_request()},
        )
        self.assertFalse(patch_serializer.is_valid())
        self.assertIn("categoriesId", patch_serializer.errors)

    def test_patch_unit_to_count_with_existing_fractional_quantity_is_rejected(self):
        serializer = LimitSerializer(data=self.valid_data, context={"request": self._get_request()})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        limit = serializer.save()

        patch_serializer = LimitSerializer(
            limit,
            data={"unit": "COUNT"},
            partial=True,
            context={"request": self._get_request()},
        )
        self.assertFalse(patch_serializer.is_valid())
        self.assertIn("quantity", patch_serializer.errors)


class LimitComparisonTest(TestCase):

    def setUp(self):
        self.user = User.objects.create_user(username="limit-cmp-user", password="test-password")
        self.other_user = User.objects.create_user(username="limit-cmp-other", password="test-password")
        self.provider = Provider.objects.create(id="cmp-provider", name="Provider")
        self.cat_streaming = Category.objects.create(id="cmp-cat-1", name="Streaming", icon="🎬")
        self.cat_music = Category.objects.create(id="cmp-cat-2", name="Music", icon="🎵")
        self.cat_cloud = Category.objects.create(id="cmp-cat-3", name="Cloud", icon="☁️")
        self.created_at = datetime.datetime(2026, 12, 21, 9, 30, tzinfo=datetime.timezone.utc)

    def _create_subscription(
        self,
        sub_id,
        user,
        amount,
        currency="EUR",
        renewal_amount=1,
        renewal_unit=RenewalUnit.MONTHS,
        categories=None,
    ):
        sub = Subscription.objects.create(
            id=sub_id,
            user=user,
            createdAt=self.created_at,
            name=sub_id,
            providerId=self.provider,
            price=Decimal(amount),
            price_currency=currency,
            renewal_amount=renewal_amount,
            renewal_unit=renewal_unit,
            bookingDate=datetime.date(2026, 1, 1),
        )
        if categories:
            sub.categoryIds.set(categories)
        return sub

    def _create_limit(
        self, limit_id, unit="EUR", quantity="40.00",
        period=AggregationPeriod.MONTHLY, categories=None,
    ):
        limit = Limit.objects.create(
            client_id=limit_id,
            user=self.user,
            createdAt=self.created_at,
            unit=unit,
            quantity=Decimal(quantity),
            period=period,
        )
        if categories:
            limit.categories.set(categories)
        return limit

    def test_monthly_currency_limit_normalizes_renewals_and_computes_headroom(self):
        # 10 €/month + 120 €/year (= 10 €/month) => 20.00 €/month vs 40.00 € limit
        self._create_subscription("s1", self.user, "10.00", categories=[self.cat_streaming])
        self._create_subscription(
            "s2", self.user, "120.00", renewal_unit=RenewalUnit.YEARS, categories=[self.cat_music]
        )
        limit = self._create_limit("l1", unit="EUR", quantity="40.00", period=AggregationPeriod.MONTHLY)

        result = evaluate_limit(limit)

        self.assertEqual(
            result,
            LimitComparison(
                used=Decimal("20.00"),
                limit=Decimal("40.00"),
                excluded_by_category_count=0,
                excluded_by_currency_count=0,
            ),
        )

    def test_yearly_currency_limit_exact_match_has_zero_difference(self):
        # 20 €/month => 240.00 €/year vs 240.00 € limit
        self._create_subscription("s1", self.user, "20.00", categories=[self.cat_streaming])
        limit = self._create_limit("l1", unit="EUR", quantity="240.00", period=AggregationPeriod.YEARLY)

        result = evaluate_limit(limit)

        self.assertEqual(result.used, Decimal("240.00"))
        self.assertEqual(result.limit - result.used, Decimal("0.00"))

    def test_exceeded_currency_limit_returns_negative_difference(self):
        self._create_subscription("s1", self.user, "45.50", categories=[self.cat_streaming])
        limit = self._create_limit("l1", unit="EUR", quantity="40.00")

        result = evaluate_limit(limit)

        self.assertEqual(result.used, Decimal("45.50"))
        self.assertEqual(result.limit - result.used, Decimal("-5.50"))

    def test_category_filter_includes_matching_subs_once_and_counts_category_exclusions(self):
        # s1 is in both Streaming & Music -> must only be summed once
        self._create_subscription(
            "s1", self.user, "15.00", categories=[self.cat_streaming, self.cat_music]
        )
        self._create_subscription("s2", self.user, "50.00", categories=[self.cat_cloud])
        limit = self._create_limit(
            "l1", unit="EUR", quantity="30.00", categories=[self.cat_streaming, self.cat_music]
        )

        result = evaluate_limit(limit)

        self.assertEqual(result.used, Decimal("15.00"))
        self.assertEqual(result.limit - result.used, Decimal("15.00"))
        self.assertEqual(result.excluded_by_category_count, 1)
        self.assertEqual(result.excluded_by_currency_count, 0)

    def test_currency_limit_tracks_category_and_currency_exclusions_separately(self):
        self._create_subscription("eur-stream", self.user, "12.00", categories=[self.cat_streaming])
        self._create_subscription("usd-stream", self.user, "15.00", "USD", categories=[self.cat_streaming])
        self._create_subscription("gbp-cloud", self.user, "10.00", "GBP", categories=[self.cat_cloud])
        limit = self._create_limit(
            "l1", unit="EUR", quantity="20.00", categories=[self.cat_streaming]
        )

        result = evaluate_limit(limit)

        self.assertEqual(result.used, Decimal("12.00"))
        self.assertEqual(result.limit - result.used, Decimal("8.00"))
        # gbp-cloud is filtered out by category; usd-stream matches category but not currency
        self.assertEqual(result.excluded_by_category_count, 1)
        self.assertEqual(result.excluded_by_currency_count, 1)

    def test_rounds_only_final_sum_matching_total_costs(self):
        # Each is 10 * 52 / 3 = 173.333... €/year; summed = 346.666... => 346.67 €/year, 28.89 €/month
        self._create_subscription("s1", self.user, "10.00", "EUR", 3, RenewalUnit.WEEKS, [self.cat_streaming])
        self._create_subscription("s2", self.user, "10.00", "EUR", 3, RenewalUnit.WEEKS, [self.cat_streaming])
        yearly_limit = self._create_limit("l-y", unit="EUR", quantity="400.00", period=AggregationPeriod.YEARLY)
        monthly_limit = self._create_limit("l-m", unit="EUR", quantity="30.00", period=AggregationPeriod.MONTHLY)

        self.assertEqual(evaluate_limit(yearly_limit).used, Decimal("346.67"))
        self.assertEqual(evaluate_limit(monthly_limit).used, Decimal("28.89"))

    def test_count_limit_counts_distinct_matching_subs_across_currencies_and_periods(self):
        self._create_subscription(
            "s1", self.user, "10.00", categories=[self.cat_streaming, self.cat_music]
        )
        self._create_subscription("s2", self.user, "12.00", "USD", 1, RenewalUnit.YEARS, [self.cat_music])
        self._create_subscription("s3", self.user, "5.00", "GBP", categories=[self.cat_cloud])

        monthly_count = self._create_limit(
            "l-cm", unit="COUNT", quantity="2", categories=[self.cat_streaming, self.cat_music]
        )
        yearly_all_count = self._create_limit("l-cy", unit="COUNT", quantity="5", period=AggregationPeriod.YEARLY)

        res_filtered = evaluate_limit(monthly_count)
        self.assertEqual(
            res_filtered,
            LimitComparison(
                used=Decimal("2"),
                limit=Decimal("2"),
                excluded_by_category_count=1,
                excluded_by_currency_count=0,
            ),
        )

        res_all = evaluate_limit(yearly_all_count)
        self.assertEqual(
            res_all,
            LimitComparison(
                used=Decimal("3"),
                limit=Decimal("5"),
                excluded_by_category_count=0,
                excluded_by_currency_count=0,
            ),
        )

    def test_excludes_other_users_subscriptions_even_when_passed_explicitly(self):
        own = self._create_subscription("own", self.user, "10.00", categories=[self.cat_streaming])
        other = self._create_subscription("other", self.other_user, "99.00", categories=[self.cat_streaming])
        limit = self._create_limit("l1", unit="EUR", quantity="20.00")

        self.assertEqual(evaluate_limit(limit).used, Decimal("10.00"))
        self.assertEqual(evaluate_limit(limit, subscriptions=[own, other, own]).used, Decimal("10.00"))

    def test_no_subscriptions_returns_zero_usage(self):
        limit = self._create_limit("l1", unit="EUR", quantity="25.00")

        result = evaluate_limit(limit)

        self.assertEqual(
            result,
            LimitComparison(
                used=Decimal("0.00"),
                limit=Decimal("25.00"),
                excluded_by_category_count=0,
                excluded_by_currency_count=0,
            ),
        )


class LimitViewSetTest(TestCase):
    client_class = APIClient
    URL = "/api/limits/"
    CREATED_AT = "2026-12-21T09:30:00Z"

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="limit-owner")
        cls.other_user = User.objects.create_user(username="other-limit-owner")
        cls.provider = Provider.objects.create(id="limit-api-provider", name="Provider")
        cls.streaming = Category.objects.create(id="limit-api-streaming", name="Streaming", icon="video")
        cls.music = Category.objects.create(id="limit-api-music", name="Music", icon="music")

    def _post_limit(self, **overrides):
        return self.client.post(self.URL, {
            "id": "limit-api-1",
            "createdAt": self.CREATED_AT,
            "unit": "EUR",
            "quantity": 40,
            "period": "monthly",
            "categoriesId": [self.streaming.pk],
            **overrides,
        }, format="json")

    def _create_subscription(self, sub_id, user, currency, category):
        subscription = Subscription.objects.create(
            id=sub_id,
            user=user,
            createdAt=self.CREATED_AT,
            providerId=self.provider,
            price=Decimal("120.00"),
            price_currency=currency,
            renewal_unit=RenewalUnit.YEARS,
            renewal_amount=1,
        )
        subscription.categoryIds.add(category)

    def test_create_requires_authentication(self):
        response = self._post_limit()

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(Limit.objects.exists())

    def test_creates_limit_for_request_user_and_returns_computed_usage(self):
        self._create_subscription("own-eur", self.user, "EUR", self.streaming)
        self._create_subscription("own-usd", self.user, "USD", self.streaming)
        self._create_subscription("own-music", self.user, "EUR", self.music)
        self._create_subscription("other-eur", self.other_user, "EUR", self.streaming)
        self.client.force_authenticate(user=self.user)

        response = self._post_limit(user=self.other_user.pk, usage={"used": 999})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.json(), {
            "id": "limit-api-1",
            "createdAt": self.CREATED_AT,
            "unit": "EUR",
            "quantity": 40,
            "period": "monthly",
            "categoriesId": [self.streaming.pk],
            "usage": {
                "used": 10,
                "excludedByCategoryCount": 1,
                "excludedByCurrencyCount": 1,
            },
        })
        limit = Limit.objects.get(user=self.user, client_id="limit-api-1")
        self.assertSequenceEqual(limit.categories.all(), [self.streaming])

    def test_creates_count_limit_with_no_category_filter(self):
        self._create_subscription("own-usd", self.user, "USD", self.streaming)
        self._create_subscription("own-eur", self.user, "EUR", self.music)
        self.client.force_authenticate(user=self.user)

        response = self._post_limit(unit="COUNT", quantity=1, period="yearly", categoriesId=None)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(response.json()["categoriesId"])
        self.assertFalse(Limit.objects.get(user=self.user, client_id="limit-api-1").categories.exists())
        self.assertEqual(response.json()["usage"], {
            "used": 2,
            "excludedByCategoryCount": 0,
            "excludedByCurrencyCount": 0,
        })

    def test_rejects_invalid_category_filter(self):
        self.client.force_authenticate(user=self.user)

        for categories in ([], [None], ["missing"], {self.streaming.pk: True}):
            with self.subTest(categories=categories):
                response = self._post_limit(categoriesId=categories)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("categoriesId", response.json())
        self.assertFalse(Limit.objects.exists())

    def test_duplicate_client_id_for_same_user_leaves_existing_limit_unchanged(self):
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self._post_limit().status_code, status.HTTP_201_CREATED)

        response = self._post_limit(quantity=80)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("id", response.json())
        limit = Limit.objects.get(user=self.user, client_id="limit-api-1")
        self.assertEqual(limit.quantity, Decimal("40.00"))

    def test_shared_client_id_addresses_only_the_authenticated_users_limit(self):
        client_id = "limit-api-1"
        url = f"{self.URL}{client_id}/"
        self.client.force_authenticate(user=self.other_user)
        self.assertEqual(self._post_limit(quantity=80).status_code, status.HTTP_201_CREATED)

        self.client.force_authenticate(user=self.user)
        response = self._post_limit()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["id"], client_id)
        self.assertEqual([limit["quantity"] for limit in self.client.get(self.URL).json()], [40])

        response = self.client.patch(url, {"id": client_id, "quantity": 60}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["quantity"], 60)
        self.assertEqual(
            Limit.objects.get(user=self.user, client_id=client_id).quantity, Decimal("60.00"),
        )
        self.assertEqual(
            Limit.objects.get(user=self.other_user, client_id=client_id).quantity, Decimal("80.00"),
        )

        self.assertEqual(self.client.delete(url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Limit.objects.filter(user=self.user, client_id=client_id).exists())
        self.assertTrue(Limit.objects.filter(user=self.other_user, client_id=client_id).exists())

    def test_list_requires_authentication(self):
        response = self.client.get(self.URL)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_list_returns_empty_array_without_limits(self):
        self.client.force_authenticate(user=self.user)

        response = self.client.get(self.URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), [])

    def test_list_returns_only_owned_limits_with_current_usage(self):
        self.client.force_authenticate(user=self.other_user)
        self.assertEqual(self._post_limit(id="other-limit").status_code, status.HTTP_201_CREATED)
        self._create_subscription("other-sub", self.other_user, "EUR", self.streaming)

        self.client.force_authenticate(user=self.user)
        self.assertEqual(self._post_limit(id="a-streaming").status_code, status.HTTP_201_CREATED)
        self.assertEqual(self._post_limit(
            id="b-count", unit="COUNT", quantity=5, categoriesId=None,
        ).status_code, status.HTTP_201_CREATED)
        self._create_subscription("own-eur", self.user, "EUR", self.streaming)
        self._create_subscription("own-usd", self.user, "USD", self.streaming)
        self._create_subscription("own-music", self.user, "EUR", self.music)

        # Limits, their categories, subscriptions, and their categories: one query each.
        with self.assertNumQueries(4):
            response = self.client.get(self.URL)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        limits = response.json()
        self.assertEqual([limit["id"] for limit in limits], ["a-streaming", "b-count"])
        self.assertEqual(limits[0]["categoriesId"], [self.streaming.pk])
        self.assertEqual(limits[0]["usage"], {
            "used": 10,
            "excludedByCategoryCount": 1,
            "excludedByCurrencyCount": 1,
        })
        self.assertIsNone(limits[1]["categoriesId"])
        self.assertEqual(limits[1]["usage"], {
            "used": 3,
            "excludedByCategoryCount": 0,
            "excludedByCurrencyCount": 0,
        })

    def test_delete_own_limit_keeps_its_category(self):
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self._post_limit().status_code, status.HTTP_201_CREATED)
        url = f"{self.URL}limit-api-1/"

        response = self.client.delete(url)

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(response.content, b"")
        self.assertFalse(Limit.objects.filter(user=self.user, client_id="limit-api-1").exists())
        self.assertTrue(Category.objects.filter(pk=self.streaming.pk).exists())
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)

    def test_delete_requires_authentication_and_hides_other_users_limits(self):
        self.client.force_authenticate(user=self.other_user)
        self.assertEqual(self._post_limit().status_code, status.HTTP_201_CREATED)
        url = f"{self.URL}limit-api-1/"

        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(Limit.objects.filter(user=self.other_user, client_id="limit-api-1").exists())

    def test_patch_recalculates_usage_and_preserves_omitted_fields(self):
        self._create_subscription("own-stream", self.user, "EUR", self.streaming)
        self._create_subscription("own-music", self.user, "EUR", self.music)
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self._post_limit().status_code, status.HTTP_201_CREATED)
        url = f"{self.URL}limit-api-1/"

        response = self.client.patch(url, {"period": "yearly", "quantity": 300}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {
            "id": "limit-api-1",
            "createdAt": self.CREATED_AT,
            "unit": "EUR",
            "quantity": 300,
            "period": "yearly",
            "categoriesId": [self.streaming.pk],
            "usage": {"used": 120, "excludedByCategoryCount": 1, "excludedByCurrencyCount": 0},
        })

        response = self.client.patch(url, {"categoriesId": None}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.json()["categoriesId"])
        self.assertEqual(response.json()["usage"], {
            "used": 240, "excludedByCategoryCount": 0, "excludedByCurrencyCount": 0,
        })
        limit = Limit.objects.get(user=self.user, client_id="limit-api-1")
        self.assertEqual(limit.quantity, Decimal("300.00"))
        self.assertEqual(limit.period, AggregationPeriod.YEARLY)
        self.assertFalse(limit.categories.exists())

    def test_patch_rejects_invalid_changes_without_saving(self):
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self._post_limit(quantity=40.50).status_code, status.HTTP_201_CREATED)
        url = f"{self.URL}limit-api-1/"

        for data, field in (
            ({"id": "renamed"}, "id"),
            ({"createdAt": "2026-12-22T09:30:00Z", "quantity": 60}, "createdAt"),
            ({"unit": "COUNT"}, "quantity"),
            ({"quantity": 60, "categoriesId": []}, "categoriesId"),
        ):
            with self.subTest(data=data):
                response = self.client.patch(url, data, format="json")
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn(field, response.json())

        limit = Limit.objects.get()
        self.assertEqual(limit.client_id, "limit-api-1")
        self.assertEqual(limit.createdAt, datetime.datetime.fromisoformat(self.CREATED_AT))
        self.assertEqual(limit.unit, "EUR")
        self.assertEqual(limit.quantity, Decimal("40.50"))
        self.assertSequenceEqual(limit.categories.all(), [self.streaming])

    def test_patch_requires_authentication_and_hides_other_users_limits(self):
        self.client.force_authenticate(user=self.other_user)
        self.assertEqual(self._post_limit().status_code, status.HTTP_201_CREATED)
        url = f"{self.URL}limit-api-1/"

        self.client.force_authenticate(user=None)
        response = self.client.patch(url, {"quantity": 60}, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.user)
        response = self.client.patch(url, {"quantity": 60}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            Limit.objects.get(user=self.other_user, client_id="limit-api-1").quantity,
            Decimal("40.00"),
        )


class CategoryViewSetTest(TestCase):
    client_class = APIClient
    URL = "/api/categories/"

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="category-user")
        cls.staff = User.objects.create_user(username="category-staff", is_staff=True)
        cls.category = Category.objects.create(id="streaming", name="Streaming", icon="video")
        cls.limit = Limit.objects.create(
            user=cls.staff,
            client_id="filtered-limit",
            createdAt=datetime.datetime(2026, 12, 21, tzinfo=datetime.timezone.utc),
            unit="EUR",
            quantity=Decimal("40.00"),
            period=AggregationPeriod.MONTHLY,
        )
        cls.limit.categories.add(cls.category)

    @property
    def detail_url(self):
        return f"{self.URL}{self.category.pk}/"

    def test_requires_authentication(self):
        self.assertEqual(self.client.get(self.URL).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.delete(self.detail_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_regular_user_can_read_and_create_categories(self):
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.get(self.URL).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(self.detail_url).json()["id"], self.category.pk)

        payload = {"id": "music", "name": "Music", "icon": "music"}
        response = self.client.post(self.URL, payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json(), payload)

    def test_regular_user_cannot_modify_or_delete_shared_categories(self):
        self.client.force_authenticate(user=self.user)
        payload = {"id": self.category.pk, "name": "Changed", "icon": "video"}
        for method in (self.client.put, self.client.patch, self.client.delete):
            with self.subTest(method=method.__name__):
                response = method(self.detail_url, payload, format="json")
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        self.category.refresh_from_db()
        self.assertEqual(self.category.name, "Streaming")
        self.assertTrue(self.limit.categories.filter(pk=self.category.pk).exists())

    def test_staff_can_modify_and_delete_shared_categories(self):
        self.client.force_authenticate(user=self.staff)
        response = self.client.patch(self.detail_url, {"name": "Video"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["name"], "Video")

        payload = {"id": self.category.pk, "name": "Movies", "icon": "film"}
        response = self.client.put(self.detail_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), payload)

        self.assertEqual(self.client.delete(self.detail_url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Category.objects.filter(pk=self.category.pk).exists())
        self.assertFalse(Limit.objects.filter(pk=self.limit.pk).exists())


class SubscriptionUpdateApiTest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="update-user", password="test-password")
        self.other_user = User.objects.create_user(username="other-update-user", password="test-password")
        self.provider = Provider.objects.create(id="update-provider", name="Netflix")
        self.other_provider = Provider.objects.create(id="update-provider-2", name="Disney")
        self.category = Category.objects.create(id="update-category", name="Streaming", icon="🎬")
        self.subscription = self._create_subscription("update-sub", self.user)
        self.url = "/api/subscriptions/update-sub/"
        self.full_data = {
            "id": "update-sub",
            "createdAt": "2024-01-01T00:00:00Z",
            "name": "Netflix Premium",
            "providerId": "update-provider-2",
            "categoriesId": ["update-category"],
            "price": {"amount": 17.99, "currency": "EUR"},
            "renewal": {"amount": 1, "unit": "years"},
            "bookingDate": "2024-02-01",
        }

    def _create_subscription(self, subscription_id, user):
        return Subscription.objects.create(
            id=subscription_id,
            createdAt="2024-01-01T00:00:00Z",
            name="Netflix",
            providerId=self.provider,
            price=9.99,
            price_currency="EUR",
            renewal_amount=1,
            renewal_unit="months",
            bookingDate="2024-01-15",
            user=user,
        )

    def test_put_replaces_all_fields(self):
        # Arrange
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.put(self.url, self.full_data, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.json())
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.name, "Netflix Premium")
        self.assertEqual(self.subscription.providerId, self.other_provider)
        self.assertEqual(float(self.subscription.price.amount), 17.99)
        self.assertEqual(self.subscription.renewal_unit, "years")
        self.assertEqual(str(self.subscription.bookingDate), "2024-02-01")
        self.assertEqual(list(self.subscription.categoryIds.all()), [self.category])
        self.assertEqual(response.json()["name"], "Netflix Premium")
        self.assertEqual(response.json()["price"], {"amount": 17.99, "currency": "EUR"})

    def test_put_without_required_field_fails(self):
        # Arrange
        data = {k: v for k, v in self.full_data.items() if k != "price"}
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.put(self.url, data, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("price", response.json())

    def test_patch_changes_only_given_fields(self):
        # Arrange
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.patch(self.url, {"name": "Netflix Basic"}, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.json())
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.name, "Netflix Basic")
        self.assertEqual(float(self.subscription.price.amount), 9.99)

    def test_patch_empty_name_fails_and_keeps_data(self):
        # Arrange
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.patch(self.url, {"name": ""}, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json())
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.name, "Netflix")

    def test_patch_other_id_fails_and_creates_no_copy(self):
        # Arrange
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.patch(self.url, {"id": "neue-id"}, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("id", response.json())
        self.assertEqual(list(Subscription.objects.values_list("id", flat=True)), ["update-sub"])

    def test_put_other_created_at_fails(self):
        # Arrange
        data = {**self.full_data, "createdAt": "2030-01-01T00:00:00Z"}
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.put(self.url, data, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("createdAt", response.json())
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.name, "Netflix")

    def test_patch_other_users_subscription_returns_404(self):
        # Arrange
        self._create_subscription("foreign-sub", self.other_user)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.patch("/api/subscriptions/foreign-sub/", {"name": "Gekapert"}, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(Subscription.objects.get(id="foreign-sub").name, "Netflix")

    def test_update_requires_authentication(self):
        # Arrange: Client ist nicht authentifiziert (siehe setUp)

        # Act
        response = self.client.patch(self.url, {"name": "Netflix Basic"}, format="json")

        # Assert
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
