from django.db.models.signals import pre_delete
from django.dispatch import receiver

from .models import Category, Limit


@receiver(pre_delete, sender=Category)
def delete_limits_losing_last_category(sender, instance, **kwargs):
  """Delete category-filtered limits when their last linked category is deleted.

  Limits with no linked categories (representing all/future categories) are not
  linked to `instance` and remain untouched.
  """
  affected_limit_ids = list(
    Limit.objects.filter(categories=instance).values_list("id", flat=True)
  )
  if not affected_limit_ids:
    return

  instance.limits.clear()
  Limit.objects.filter(id__in=affected_limit_ids, categories__isnull=True).delete()
