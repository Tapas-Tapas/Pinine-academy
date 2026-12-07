from django.db import migrations, models

DEFAULTS = [
    # key, label, show_from
    ("students", "students registered", 100),
    ("tests_taken", "mock tests taken", 100),
    ("books", "books published", 5),
    ("papers", "previous-year papers", 5),
]


def seed(apps, schema_editor):
    HomeStat = apps.get_model("core", "HomeStat")
    for i, (key, label, show_from) in enumerate(DEFAULTS):
        HomeStat.objects.get_or_create(key=key, defaults={"label": label, "show_from": show_from, "position": i})


class Migration(migrations.Migration):
    dependencies = [("core", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="HomeStat",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("key", models.CharField(choices=[("students", "Students registered"), ("tests_taken", "Mock tests taken"), ("books", "Books published"), ("papers", "Previous-year papers")], max_length=20, unique=True)),
                ("mode", models.CharField(choices=[("auto", "Automatic"), ("custom", "My number"), ("hidden", "Hide")], default="auto", max_length=10)),
                ("custom_value", models.CharField(blank=True, help_text="Shown as typed, e.g. 5,000+ or 2015–2026", max_length=24)),
                ("label", models.CharField(max_length=40)),
                ("show_from", models.PositiveIntegerField(default=0, help_text="Automatic counts stay hidden below this")),
                ("position", models.PositiveSmallIntegerField(default=0)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "ordering": ["position", "id"],
                "constraints": [
                    models.CheckConstraint(condition=models.Q(("mode__in", ["auto", "custom", "hidden"])), name="homestat_mode_valid"),
                    models.CheckConstraint(condition=models.Q(("custom_value", ""), ("mode", "custom"), _negated=True), name="homestat_custom_has_value"),
                    models.CheckConstraint(condition=models.Q(("label", ""), _negated=True), name="homestat_has_label"),
                ],
            },
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
