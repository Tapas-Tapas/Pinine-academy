from django.conf import settings
from django.db import models


class ContactMessage(models.Model):
    TOPICS = [
        ("order", "Book order or delivery"),
        ("exam", "Mock test or result"),
        ("bulk", "Bulk order for school or coaching"),
        ("account", "Account and login"),
        ("other", "Something else"),
    ]
    ROLES = [("student", "Student"), ("parent", "Parent"), ("teacher", "Teacher or school")]

    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    topic = models.CharField(max_length=20, choices=TOPICS, default="other")
    sender_role = models.CharField(max_length=20, choices=ROLES, default="student")
    order_number = models.CharField(max_length=20, blank=True)
    message = models.TextField(max_length=3000)
    handled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(phone="", email=""), name="contact_has_phone_or_email"
            )
        ]


class AuditLog(models.Model):
    """Append-only record of every admin change."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    action = models.CharField(max_length=60)
    target_type = models.CharField(max_length=60)
    target_id = models.CharField(max_length=60)
    before = models.JSONField(null=True, blank=True)
    after = models.JSONField(null=True, blank=True)
    request_id = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["target_type", "target_id"])]

    def save(self, *args, **kwargs):
        if self.pk:
            raise RuntimeError("Audit log entries cannot be changed")
        super().save(*args, **kwargs)


class JobRun(models.Model):
    """Heartbeat for each scheduled job. The deep health check reads this."""

    name = models.CharField(max_length=60, unique=True)
    last_started_at = models.DateTimeField(null=True)
    last_success_at = models.DateTimeField(null=True)
    last_error = models.TextField(blank=True)
    last_duration_ms = models.PositiveIntegerField(default=0)
    last_processed = models.PositiveIntegerField(default=0)


class HomeStat(models.Model):
    """One number in the home page band. Each is counted from the database,
    replaced by a number the admin types, or hidden."""

    class Key(models.TextChoices):
        STUDENTS = "students", "Students registered"
        TESTS_TAKEN = "tests_taken", "Mock tests taken"
        BOOKS = "books", "Books published"
        PAPERS = "papers", "Previous-year papers"

    class Mode(models.TextChoices):
        AUTO = "auto", "Automatic"
        CUSTOM = "custom", "My number"
        HIDDEN = "hidden", "Hide"

    key = models.CharField(max_length=20, choices=Key.choices, unique=True)
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.AUTO)
    custom_value = models.CharField(max_length=24, blank=True, help_text="Shown as typed, e.g. 5,000+ or 2015–2026")
    label = models.CharField(max_length=40)
    show_from = models.PositiveIntegerField(default=0, help_text="Automatic counts stay hidden below this")
    position = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(mode__in=["auto", "custom", "hidden"]), name="homestat_mode_valid"),
            models.CheckConstraint(condition=~models.Q(mode="custom", custom_value=""), name="homestat_custom_has_value"),
            models.CheckConstraint(condition=~models.Q(label=""), name="homestat_has_label"),
        ]

    def __str__(self):
        return self.label



class ToppersWeek(models.Model):
    """The Sunday test's toppers: up to 3 for JEE and 3 for NEET, chosen by an admin.
    Visitors see a week only once it is published, which needs the admin to confirm
    that the students (or their parents) agreed to be shown."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    test_date = models.DateField(unique=True, help_text="The Sunday the test was held")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    permission_confirmed = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-test_date"]
        indexes = [models.Index(fields=["status", "-test_date"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(status__in=["draft", "published"]), name="week_status_valid"),
            models.CheckConstraint(
                condition=~models.Q(status="published") | models.Q(permission_confirmed=True), name="week_published_needs_permission"
            ),
        ]

    def __str__(self):
        return f"Toppers {self.test_date}"


class WeeklyTopper(models.Model):
    class Stream(models.TextChoices):
        JEE = "jee", "JEE"
        NEET = "neet", "NEET"

    week = models.ForeignKey(ToppersWeek, on_delete=models.CASCADE, related_name="toppers")
    stream = models.CharField(max_length=4, choices=Stream.choices)
    place = models.PositiveSmallIntegerField()
    student_name = models.CharField(max_length=60)
    photo_public_id = models.CharField(max_length=200, blank=True)
    photo_url = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["stream", "place"]
        constraints = [
            models.UniqueConstraint(fields=["week", "stream", "place"], name="weekly_topper_one_per_place"),
            models.CheckConstraint(condition=models.Q(place__gte=1, place__lte=3), name="weekly_topper_place_1_to_3"),
            models.CheckConstraint(condition=models.Q(stream__in=["jee", "neet"]), name="weekly_topper_stream_valid"),
            models.CheckConstraint(condition=~models.Q(student_name=""), name="weekly_topper_has_name"),
            models.CheckConstraint(
                condition=(models.Q(photo_public_id="") & models.Q(photo_url="")) | (~models.Q(photo_public_id="") & ~models.Q(photo_url="")),
                name="weekly_topper_photo_complete",
            ),
        ]

    def __str__(self):
        return f"{self.get_stream_display()} #{self.place} {self.student_name}"


class TeamMember(models.Model):
    """A person who runs the academy, shown on the About page. Admins add,
    order and hide them; visitors see only visible ones, in sort_order."""

    name = models.CharField(max_length=80)
    designation = models.CharField(max_length=80)
    photo_public_id = models.CharField(max_length=200, blank=True)
    photo_url = models.URLField(max_length=500, blank=True)
    sort_order = models.PositiveIntegerField(default=0, db_index=True)
    is_visible = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [
            models.CheckConstraint(condition=~models.Q(name=""), name="team_member_has_name"),
            models.CheckConstraint(condition=~models.Q(designation=""), name="team_member_has_designation"),
            models.CheckConstraint(
                condition=(models.Q(photo_public_id="") & models.Q(photo_url="")) | (~models.Q(photo_public_id="") & ~models.Q(photo_url="")),
                name="team_member_photo_complete",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.designation})"
