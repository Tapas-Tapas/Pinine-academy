from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, password, **extra):
        if not email:
            raise ValueError("Email is required")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("role", User.Role.STUDENT)
        return self._create(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.update(role=User.Role.ADMIN, is_staff=True, is_superuser=True, email_verified=True)
        return self._create(email, password, **extra)


class User(AbstractUser):
    class Role(models.TextChoices):
        STUDENT = "student"
        ADMIN = "admin"

    class StudentClass(models.TextChoices):
        C9 = "9", "Class 9"
        C10 = "10", "Class 10"
        C11 = "11", "Class 11"
        C12 = "12", "Class 12"
        DROPPER = "dropper", "Dropper"

    class Target(models.TextChoices):
        JEE = "jee", "JEE Main and Advanced"
        NEET = "neet", "NEET"
        BOARDS = "boards", "Board exams only"

    username = None
    email = models.EmailField("email address", unique=True)
    full_name = models.CharField(max_length=120, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    whatsapp = models.CharField(max_length=20, blank=True, help_text="Stored for orders and reminders; not verified")
    google_sub = models.CharField(max_length=64, null=True, blank=True, unique=True)
    student_class = models.CharField(max_length=10, choices=StudentClass.choices, blank=True)
    target_exam = models.CharField(max_length=10, choices=Target.choices, blank=True)
    medium = models.CharField(max_length=20, default="English")
    email_verified = models.BooleanField(default=False)
    parental_consent_at = models.DateTimeField(null=True, blank=True)
    # Exam access, granted by an admin. Each lasts to the end of its date (India time); empty = none.
    live_access_until = models.DateField(null=True, blank=True, help_text="May take live (weekend) tests until this date")
    practice_access_until = models.DateField(null=True, blank=True, help_text="May take PYQ papers and chapter tests until this date")
    # Students may be signed in on one device at a time. Each sign-in picks a new id and puts it in
    # the tokens; a token carrying an older id is refused, so the previous device is signed out.
    session_id = models.CharField(max_length=32, blank=True, editable=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = UserManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(Lower("email"), name="user_email_ci_unique"),
            models.CheckConstraint(condition=models.Q(role__in=["student", "admin"]), name="user_role_valid"),
        ]

    def save(self, *args, **kwargs):
        self.email = (self.email or "").strip().lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email


class EmailOTP(models.Model):
    class Purpose(models.TextChoices):
        VERIFY = "verify"
        LOGIN = "login"
        RESET = "reset"

    email = models.EmailField(db_index=True)
    purpose = models.CharField(max_length=10, choices=Purpose.choices)
    code_hash = models.CharField(max_length=64)  # HMAC-SHA256, never the plain code
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    consumed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["email", "purpose", "-created_at"])]
