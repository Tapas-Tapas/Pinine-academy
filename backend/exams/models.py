from django.conf import settings
from django.db import models
from django.db.models import Q


class Exam(models.Model):
    class ExamType(models.TextChoices):
        JEE_MAIN = "jee_main", "JEE Main"
        JEE_ADV = "jee_advanced", "JEE Advanced"
        NEET = "neet", "NEET"
        BOARD_9 = "board_9", "Class 9"
        BOARD_10 = "board_10", "Class 10"
        BOARD_11 = "board_11", "Class 11"
        BOARD_12 = "board_12", "Class 12"

    class Category(models.TextChoices):
        LIVE = "live", "Live mock test"
        PYQ = "pyq", "Previous year paper"
        PRACTICE = "practice", "Chapter / practice test"

    class Status(models.TextChoices):
        # One-way: draft -> scheduled -> live -> closed -> published
        DRAFT = "draft"
        SCHEDULED = "scheduled"
        LIVE = "live"
        CLOSED = "closed"
        PUBLISHED = "published"

    class ResultMode(models.TextChoices):
        AFTER_PUBLISH = "after_publish", "After the admin publishes"
        IMMEDIATE = "immediate", "Right after submitting (no rank)"

    title = models.CharField(max_length=200)
    exam_type = models.CharField(max_length=20, choices=ExamType.choices, db_index=True)
    category = models.CharField(max_length=10, choices=Category.choices, default=Category.LIVE)
    difficulty = models.CharField(max_length=20, default="Moderate")
    duration_minutes = models.PositiveSmallIntegerField()
    opens_at = models.DateTimeField(null=True, blank=True)
    closes_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT, db_index=True)
    max_attempts = models.PositiveSmallIntegerField(default=1)
    shuffle_questions = models.BooleanField(default=True)
    shuffle_options = models.BooleanField(default=False)
    result_mode = models.CharField(max_length=15, choices=ResultMode.choices, default=ResultMode.AFTER_PUBLISH)
    default_marks = models.SmallIntegerField(default=4)
    default_negative = models.SmallIntegerField(default=1)
    instructions = models.TextField(blank=True)
    results_published_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["opens_at", "-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(duration_minutes__gte=1) & Q(duration_minutes__lte=600), name="exam_duration_range"),
            models.CheckConstraint(
                condition=Q(opens_at__isnull=True) | Q(closes_at__isnull=True) | Q(closes_at__gt=models.F("opens_at")),
                name="exam_closes_after_opens",
            ),
            models.CheckConstraint(
                condition=~Q(category="live") | Q(status="draft") | (Q(opens_at__isnull=False) & Q(closes_at__isnull=False)),
                name="exam_live_needs_window",
            ),
            models.CheckConstraint(condition=~Q(category="live") | Q(max_attempts=1), name="exam_live_one_attempt"),
        ]

    def __str__(self):
        return self.title

    @property
    def is_live_category(self):
        return self.category == self.Category.LIVE


class Question(models.Model):
    class QType(models.TextChoices):
        MCQ = "mcq", "MCQ (single correct)"
        NUMERICAL = "numerical", "Numerical value"

    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="questions")
    number = models.PositiveSmallIntegerField()
    subject = models.CharField(max_length=40)
    topic = models.CharField(max_length=120, blank=True)
    chapter = models.ForeignKey("books.Chapter", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    qtype = models.CharField(max_length=10, choices=QType.choices, default=QType.MCQ)
    text = models.TextField(help_text="Markdown with LaTeX between $ signs")
    image_url = models.URLField(max_length=500, blank=True)
    options = models.JSONField(default=list, blank=True, help_text='[{"id": "a", "text": "..."}]')
    marks = models.SmallIntegerField(default=4)
    negative_marks = models.SmallIntegerField(default=1)

    class Meta:
        ordering = ["exam", "number"]
        constraints = [
            models.UniqueConstraint(fields=["exam", "number"], name="question_unique_number"),
            models.CheckConstraint(condition=Q(marks__gt=0) & Q(negative_marks__gte=0), name="question_marks_valid"),
        ]


class QuestionKey(models.Model):
    """Answer key, kept apart so student-facing code never loads it by accident."""

    question = models.OneToOneField(Question, on_delete=models.CASCADE, related_name="key", primary_key=True)
    correct_option = models.CharField(max_length=10, blank=True)
    numeric_answer = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)
    tolerance = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    solution = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=~Q(correct_option="") | Q(numeric_answer__isnull=False), name="key_has_answer"
            )
        ]


class Registration(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="exam_registrations")
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="registrations")
    reg_code = models.CharField(max_length=24, unique=True)
    name_on_result = models.CharField(max_length=120)
    whatsapp = models.CharField(max_length=20, blank=True)
    student_class = models.CharField(max_length=10, blank=True)
    medium = models.CharField(max_length=20, default="English")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "exam"], name="registration_once")]


class Attempt(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress"
        SUBMITTED = "submitted"
        AUTO_SUBMITTED = "auto_submitted"
        GRADED = "graded"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="attempts")
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="attempts")
    attempt_no = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.IN_PROGRESS, db_index=True)
    started_at = models.DateTimeField()
    deadline = models.DateTimeField()
    submitted_at = models.DateTimeField(null=True, blank=True)
    graded_at = models.DateTimeField(null=True, blank=True)
    seed = models.PositiveIntegerField()
    session_token = models.CharField(max_length=64)  # one device at a time
    time_used_seconds = models.PositiveIntegerField(default=0)
    # Proctoring. The exam screen reports each event; the server keeps the counts (they only go up)
    # and ends the attempt itself once a count passes the warning limit.
    tab_switches = models.PositiveIntegerField(default=0)
    screenshot_attempts = models.PositiveIntegerField(default=0)

    class EndReason(models.TextChoices):
        NONE = "", "Normal"
        TAB_SWITCH = "tab_switch", "Left the exam screen too often"
        SCREENSHOT = "screenshot", "Tried to take screenshots"

    end_reason = models.CharField(max_length=12, choices=EndReason.choices, blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "exam", "attempt_no"], name="attempt_unique_no"),
            models.UniqueConstraint(
                fields=["user", "exam"], condition=Q(status="in_progress"), name="attempt_one_open"
            ),
            models.CheckConstraint(condition=Q(deadline__gt=models.F("started_at")), name="attempt_deadline_after_start"),
        ]
        indexes = [models.Index(fields=["status", "deadline"])]


class RetakePass(models.Model):
    """An admin's one-off permission for one student to sit a live test outside its window
    (after a network failure or an absence). Used up when the student starts."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="retake_passes")
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="retake_passes")
    expires_at = models.DateTimeField()
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "exam"], name="retake_pass_once")]


class Answer(models.Model):
    attempt = models.ForeignKey(Attempt, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name="+")
    response = models.CharField(max_length=40, blank=True)  # option id or number as text; "" = cleared
    marked_review = models.BooleanField(default=False)
    visited = models.BooleanField(default=True)
    seq = models.PositiveIntegerField(default=0)  # newest save wins
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["attempt", "question"], name="answer_one_per_question")]


class Result(models.Model):
    attempt = models.OneToOneField(Attempt, on_delete=models.CASCADE, related_name="result")
    score = models.IntegerField()
    max_score = models.IntegerField()
    correct = models.PositiveSmallIntegerField()
    wrong = models.PositiveSmallIntegerField()
    unattempted = models.PositiveSmallIntegerField()
    accuracy = models.DecimalField(max_digits=5, decimal_places=2)
    rank = models.PositiveIntegerField(null=True, blank=True)
    percentile = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    participants = models.PositiveIntegerField(null=True, blank=True)
    weak_topics = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)


class SubjectScore(models.Model):
    result = models.ForeignKey(Result, on_delete=models.CASCADE, related_name="subjects")
    subject = models.CharField(max_length=40)
    score = models.IntegerField()
    max_score = models.IntegerField()
    correct = models.PositiveSmallIntegerField()
    wrong = models.PositiveSmallIntegerField()
    unattempted = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["result", "subject"], name="subject_score_once")]
