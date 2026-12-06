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
