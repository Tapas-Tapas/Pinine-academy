from django.conf import settings
from django.db import models
from django.db.models import Q


class Notice(models.Model):
    class Type(models.TextChoices):
        EXAM = "exam", "Exam"
        RESULT = "result", "Result"
        BOOKS = "books", "Books"
        GENERAL = "general", "General"

    class Audience(models.TextChoices):
        PUBLIC = "public", "Everyone (no login needed)"
        STUDENTS = "students", "All students"
        CLASS = "class", "One class"
        TARGET = "target", "JEE or NEET students"
        REGISTRANTS = "registrants", "Students registered for the linked exam"

    class Status(models.TextChoices):
        DRAFT = "draft"
        SCHEDULED = "scheduled"
        PUBLISHED = "published"

    type = models.CharField(max_length=10, choices=Type.choices, default=Type.GENERAL)
    title = models.CharField(max_length=200)
    summary = models.CharField(max_length=300)
    body = models.TextField()
    audience = models.CharField(max_length=12, choices=Audience.choices, default=Audience.PUBLIC)
    audience_value = models.CharField(max_length=20, blank=True, help_text="Class (9–12) or target (jee/neet)")
    linked_exam = models.ForeignKey("exams.Exam", null=True, blank=True, on_delete=models.SET_NULL, related_name="notices")
    attachment_url = models.URLField(max_length=500, blank=True)
    image_url = models.URLField(max_length=500, blank=True, help_text="Poster shown at the top of the notice")
    show_on_home = models.BooleanField(default=False, help_text="Show the poster on the home page")
    cta_label = models.CharField(max_length=40, blank=True)
    cta_link = models.CharField(max_length=200, blank=True)
    pinned = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT, db_index=True)
    publish_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    publish_results = models.BooleanField(default=False, help_text="Publish the linked exam's results with this notice")
    notify_in_app = models.BooleanField(default=True)
    notify_email = models.BooleanField(default=False)
    fanned_out_at = models.DateTimeField(null=True, blank=True)
    last_error = models.CharField(max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-pinned", "-published_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(publish_results=True, linked_exam__isnull=True), name="notice_results_need_exam"
            ),
            models.CheckConstraint(
                condition=~Q(audience="registrants", linked_exam__isnull=True), name="notice_registrants_need_exam"
            ),
            models.CheckConstraint(
                condition=~Q(status="scheduled", publish_at__isnull=True), name="notice_scheduled_needs_time"
            ),
            models.CheckConstraint(condition=~Q(show_on_home=True, image_url=""), name="notice_home_needs_image"),
        ]

    def __str__(self):
        return self.title


class Notification(models.Model):
    class EmailStatus(models.TextChoices):
        SKIP = "skip"
        PENDING = "pending"
        SENT = "sent"
        FAILED = "failed"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20)  # notice, exam_reminder, result, order
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=500, blank=True)
    link = models.CharField(max_length=200, blank=True)
    dedupe_key = models.CharField(max_length=80)
    read_at = models.DateTimeField(null=True, blank=True)
    email_status = models.CharField(max_length=8, choices=EmailStatus.choices, default=EmailStatus.SKIP)
    email_attempts = models.PositiveSmallIntegerField(default=0)
    email_next_try_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "dedupe_key"], name="notification_dedupe")]
        indexes = [
            models.Index(fields=["user", "read_at"]),
            models.Index(fields=["email_status", "email_next_try_at"], condition=Q(email_status="pending"), name="notif_email_pending"),
        ]
