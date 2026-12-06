"""Development data: books from the design, a practice paper and a live exam opening tomorrow.
Never run this on the production database."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from books.models import Book, Chapter
from exams.models import Exam, Question, QuestionKey
from notices.models import Notice

BOOKS = [
    ("Mastering Physics", "class_11_12", "Class 11", "Physics", 599, 699, "#0F1B2D"),
    ("Organic Chemistry", "class_11_12", "Class 12", "Chemistry", 649, 749, "#F2B544"),
    ("Ace Biology", "neet", "Class 11 · NEET", "Biology", 579, 649, "#0F766E"),
    ("JEE Mathematics", "jee", "JEE Main + Advanced", "Mathematics", 749, 849, "#E9E4D8"),
    ("Mathematics", "class_9_10", "Class 10", "Mathematics", 549, 599, "#2E3A8C"),
    ("JEE Main Solved Papers", "solved_papers", "2019–2025", "All", 449, 499, "#5B3FD6"),
]


class Command(BaseCommand):
    def handle(self, *args, **opts):
        if not settings.DEBUG:
            raise CommandError("seed_demo only runs with DJANGO_DEBUG=true")
        for title, cat, level, subject, price, mrp, color in BOOKS:
            book, _ = Book.objects.get_or_create(
                slug=title.lower().replace(" ", "-"),
                defaults=dict(title=title, category=cat, class_level=level, subject=subject, price=Decimal(price),
                              mrp=Decimal(mrp), stock=50, cover_color=color, is_featured=price > 590),
            )
            if subject == "Physics":
                for i, ch in enumerate(["Units and measurement", "Motion in a straight line", "Laws of motion",
                                        "Work, energy and power", "Systems of particles", "Gravitation",
                                        "Rotational motion"], 1):
                    Chapter.objects.get_or_create(book=book, number=i, defaults={"title": ch, "subject": "Physics"})
        now = timezone.now()
        for title, cat, status, opens in [("JEE Main Full Mock Test – 05", "live", "scheduled", now + timedelta(days=1)),
                                          ("JEE Main 2025 – 22 Jan, Shift 1", "pyq", "live", None)]:
            exam, created = Exam.objects.get_or_create(title=title, defaults=dict(
                exam_type="jee_main", category=cat, duration_minutes=180, status=status, opens_at=opens,
                closes_at=opens + timedelta(hours=3) if opens else None, max_attempts=1 if cat == "live" else 3,
                result_mode="after_publish" if cat == "live" else "immediate",
                instructions="+4 for correct, -1 for wrong. Numerical questions have no negative marks."))
            if created:
                for i in range(1, 16):
                    subj = ["Physics", "Chemistry", "Mathematics"][(i - 1) // 5]
                    q = Question.objects.create(
                        exam=exam, number=i, subject=subj, topic="Rotational motion" if subj == "Physics" else "",
                        text=f"Sample {subj} question {i}: find $x$ when $x^2 = {i * i}$ and $x > 0$.",
                        options=[{"id": k, "text": str(v)} for k, v in zip("abcd", (i, -i, i + 1, 0))])
                    QuestionKey.objects.create(question=q, correct_option="a", solution=f"$x = {i}$.")
        Notice.objects.get_or_create(title="JEE Main Mock Test 05 schedule released", defaults=dict(
            type="exam", summary="Tomorrow, 3 hours. Register before it opens.", body="75 questions, 300 marks.",
            status="published", published_at=now, pinned=True))
        self.stdout.write("Demo data ready.")
