from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.renderers import JSONRenderer
from rest_framework import status
from unittest.mock import patch
import json
from .models import Subscription, Provider, Category
from .serializers import SubscriptionSerializer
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
        data = {**self.valid_data, "price": {"amount": 14.99, "currency": "USD"}}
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
        serializer = SubscriptionSerializer(
            subscription,
            data=self.valid_data,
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


class TotalCostsViewTest(TestCase):

    URL = "/api/subscriptions/total-costs/"

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="total-costs-user", password="test-password")
        self.other_user = User.objects.create_user(username="other-total-costs-user", password="test-password")
        self.provider = Provider.objects.create(id="total-costs-provider", name="Provider")
        self.category = Category.objects.create(id="total-costs-category", name="Category", icon="icon")

    def _create_subscription(self, subscription_id, user, amount, currency="EUR",
                             renewal_amount=1, renewal_unit="months"):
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
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "9.99", "yearly": "119.88"}}})

    def test_yearly_subscription(self):
        # Arrange
        self._create_subscription("yearly", self.user, "120.00", renewal_unit="years")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "10.00", "yearly": "120.00"}}})

    def test_weekly_subscription(self):
        # Arrange
        self._create_subscription("weekly", self.user, "10.00", renewal_unit="weeks")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert: 52 Wochen pro Jahr
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "43.33", "yearly": "520.00"}}})

    def test_daily_subscription(self):
        # Arrange
        self._create_subscription("daily", self.user, "1.00", renewal_unit="days")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert: 365 Tage pro Jahr
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "30.42", "yearly": "365.00"}}})

    def test_renewal_amount_divides_cost(self):
        # Arrange: Abrechnung alle 3 Monate
        self._create_subscription("quarterly", self.user, "30.00", renewal_amount=3)
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "10.00", "yearly": "120.00"}}})

    def test_sums_different_renewal_intervals(self):
        # Arrange
        self._create_subscription("monthly", self.user, "10.00")
        self._create_subscription("yearly", self.user, "120.00", renewal_unit="years")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "20.00", "yearly": "240.00"}}})

    def test_rounds_only_the_sum(self):
        # Arrange: je 173,333... € pro Jahr; einzeln gerundet wären es 346,66 €
        self._create_subscription("first", self.user, "10.00", renewal_amount=3, renewal_unit="weeks")
        self._create_subscription("second", self.user, "10.00", renewal_amount=3, renewal_unit="weeks")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "28.89", "yearly": "346.67"}}})

    def test_subscription_without_renewal_counts_as_monthly(self):
        # Arrange: Altdaten ohne Abrechnungszyklus
        self._create_subscription("legacy", self.user, "5.00", renewal_amount=None, renewal_unit="")
        self.client.force_authenticate(user=self.user)

        # Act
        response = self.client.get(self.URL)

        # Assert
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "5.00", "yearly": "60.00"}}})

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
                "EUR": {"monthly": "20.00", "yearly": "240.00"},
                "USD": {"monthly": "12.50", "yearly": "150.00"},
            }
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
        self.assertEqual(response.json(), {"totals": {"EUR": {"monthly": "9.99", "yearly": "119.88"}}})
