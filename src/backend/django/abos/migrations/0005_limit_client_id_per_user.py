from decimal import Decimal

import django.core.validators
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def _copy_limits(source, target, source_id, target_id, schema_editor):
    using = schema_editor.connection.alias
    for limit in source.objects.using(using).prefetch_related("categories").iterator(chunk_size=500):
        copied = target.objects.using(using).create(
            **{target_id: getattr(limit, source_id)},
            user_id=limit.user_id,
            createdAt=limit.createdAt,
            unit=limit.unit,
            quantity=limit.quantity,
            period=limit.period,
        )
        copied.categories.set(limit.categories.all())

    if schema_editor.connection.vendor == "postgresql":
        # Flush deferred FK checks before renaming the populated table.
        schema_editor.execute("SET CONSTRAINTS ALL IMMEDIATE")


def copy_forward(apps, schema_editor):
    _copy_limits(
        apps.get_model("abos", "Limit"), apps.get_model("abos", "LimitWithClientId"),
        "id", "client_id", schema_editor,
    )


def copy_backward(apps, schema_editor):
    source = apps.get_model("abos", "LimitWithClientId")
    if (
        source.objects.using(schema_editor.connection.alias)
        .values("client_id")
        .annotate(total=models.Count("pk"))
        .filter(total__gt=1)
        .exists()
    ):
        raise RuntimeError("Cannot restore globally unique limit IDs: some client IDs are shared across users.")
    _copy_limits(source, apps.get_model("abos", "Limit"), "client_id", "id", schema_editor)


class Migration(migrations.Migration):
    dependencies = [
        ("abos", "0004_limit"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Copy into a temporary table so both the PK and the M2M FK can change types.
        migrations.CreateModel(
            name="LimitWithClientId",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("client_id", models.CharField()),
                ("createdAt", models.DateTimeField()),
                ("unit", models.CharField(
                    choices=[("COUNT", "Count"), ("EUR", "Euro"), ("USD", "US Dollar"), ("GBP", "British Pound")],
                    max_length=10,
                )),
                ("quantity", models.DecimalField(
                    decimal_places=2, max_digits=10,
                    validators=[django.core.validators.MinValueValidator(Decimal("0.01"))],
                )),
                ("period", models.CharField(choices=[("monthly", "Monthly"), ("yearly", "Yearly")], max_length=10)),
                ("categories", models.ManyToManyField(blank=True, related_name="+", to="abos.category")),
                ("user", models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE, related_name="+", to=settings.AUTH_USER_MODEL,
                )),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(fields=("user", "client_id"), name="limit_user_client_id_unique"),
                    models.CheckConstraint(condition=models.Q(quantity__gt=0), name="limit_quantity_gt_zero"),
                ],
            },
        ),
        migrations.RunPython(copy_forward, copy_backward),
        migrations.DeleteModel(name="Limit"),
        migrations.RenameModel(old_name="LimitWithClientId", new_name="Limit"),
        migrations.AlterField(
            model_name="limit", name="categories",
            field=models.ManyToManyField(blank=True, related_name="limits", to="abos.category"),
        ),
        migrations.AlterField(
            model_name="limit", name="user",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE, related_name="limits", to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
