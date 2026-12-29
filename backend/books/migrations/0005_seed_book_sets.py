"""The six book sets and their starting prices (per student). The admin can change prices later."""

from decimal import Decimal

from django.db import migrations

SETS = [
    # kind, classes, name, subjects, volumes, price
    ("foundation", (9, 10), "Foundation Set", "Physics, Chemistry, Mathematics and Biology", 10, Decimal("4000")),
    ("jee", (11, 12), "IIT-JEE Set", "Physics, Chemistry and Mathematics (PCM)", 12, Decimal("5000")),
    ("neet", (11, 12), "NEET Set", "Physics, Chemistry and Biology (PCB)", 15, Decimal("5500")),
]


def seed(apps, schema_editor):
    BookSet = apps.get_model("books", "BookSet")
    for kind, classes, name, subjects, volumes, price in SETS:
        for c in classes:
            # Leaves a set alone if it already exists, so a price the admin changed is kept.
            BookSet.objects.get_or_create(
                kind=kind, class_level=c,
                defaults={"name": name, "subjects": subjects, "volumes": volumes, "price": price},
            )


class Migration(migrations.Migration):
    dependencies = [("books", "0004_book_sets")]
    # Going back keeps the rows; dropping the table (0004 backwards) removes them.
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
