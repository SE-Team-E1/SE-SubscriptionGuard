import datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from djmoney.models.fields import MoneyField
from dateutil.relativedelta import relativedelta
from django.conf import settings
import calendar



# Create your models here.
class Currency(models.TextChoices):
  EUR = "EUR", "Euro"
  USD = "USD", "US Dollar"
  GBP = "GBP", "British Pound"


class RenewalUnit(models.TextChoices):
  DAYS = "days", "Tage"
  WEEKS = "weeks", "Wochen"
  MONTHS = "months", "Monate"
  YEARS = "years", "Jahre"


class AggregationPeriod(models.TextChoices):
  MONTHLY = "monthly", "Monthly"
  YEARLY = "yearly", "Yearly"


class Category(models.Model):
  id = models.CharField(primary_key=True)
  name = models.CharField()
  icon = models.CharField()
class Provider(models.Model):
  def __str__(self):
    return ""
  id = models.CharField(primary_key=True)
  name = models.TextField()

class Subscription(models.Model):
  Currency = Currency
  def __str__(self):
    return ""

  @property
  def renewal(self):
    return {
      "amount": self.renewal_amount,
      "unit": self.renewal_unit,
    }

  user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="subscriptions",
        null=False,  # optional je nach Wunsch; besser: False wenn immer vorhanden
        blank=True
    )
  id = models.CharField(primary_key=True)
  createdAt = models.DateTimeField()
  name = models.CharField(blank=True, default="")
  providerId = models.ForeignKey(Provider, on_delete=models.CASCADE)
  categoryIds = models.ManyToManyField(Category)
  price = MoneyField(max_digits=10, decimal_places=2, default_currency="EUR")
  renewal_amount = models.PositiveSmallIntegerField(null=True, blank=True, help_text='Zahl z.B. 3')
  renewal_unit = models.CharField(
    max_length=10, choices=RenewalUnit.choices, default=RenewalUnit.MONTHS.value, blank=True,
  )
  bookingDate = models.DateField(null=True, blank=True)


LIMIT_UNIT_COUNT = "COUNT"
LIMIT_UNIT_CHOICES = [(LIMIT_UNIT_COUNT, "Count"), *Currency.choices]


class Limit(models.Model):
  UNIT_COUNT = LIMIT_UNIT_COUNT
  UNIT_CHOICES = LIMIT_UNIT_CHOICES

  client_id = models.CharField()
  user = models.ForeignKey(
    settings.AUTH_USER_MODEL,
    on_delete=models.CASCADE,
    related_name="limits",
  )
  createdAt = models.DateTimeField()
  unit = models.CharField(max_length=10, choices=UNIT_CHOICES)
  quantity = models.DecimalField(
    max_digits=10,
    decimal_places=2,
    validators=[MinValueValidator(Decimal("0.01"))],
  )
  period = models.CharField(max_length=10, choices=AggregationPeriod.choices)
  categories = models.ManyToManyField(Category, related_name="limits", blank=True)

  class Meta:
    constraints = [
      models.UniqueConstraint(fields=["user", "client_id"], name="limit_user_client_id_unique"),
      models.CheckConstraint(
        condition=models.Q(quantity__gt=0),
        name="limit_quantity_gt_zero",
      ),
    ]

  """
  Ensure the quantity is a whole number when unit equals COUNT.
  """
  def clean(self):
    super().clean()
    if self.unit == self.UNIT_COUNT and self.quantity is not None:
      if self.quantity != self.quantity.to_integral_value():
        raise ValidationError({
          "quantity": "Quantity must be a whole number when unit is COUNT.",
        })

  def __str__(self):
    return f"{self.client_id} ({self.quantity} {self.unit}/{self.period})"
