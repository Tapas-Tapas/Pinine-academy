from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from books.models import Book, BookSet
from exams.models import Exam, Question, QuestionKey


def make_user(email="s1@example.com", verified=True, role="student", password="Str0ng-pass!", exam_access=True, **kw):
    """A user; students get a year of both kinds of exam access unless exam_access=False."""
    if exam_access and role == "student":
        until = timezone.localdate() + timedelta(days=365)
        kw.setdefault("live_access_until", until)
        kw.setdefault("practice_access_until", until)
    u = User.objects.create_user(email=email, password=password, full_name=email.split("@")[0],
                                 email_verified=verified, role=role, **kw)
    return u


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def make_book(title="Mastering Physics", slug=None):
    return Book.objects.create(title=title, slug=slug or title.lower().replace(" ", "-"), category="class_11_12")


def book_set(kind="jee", class_level=12):
    """One of the six sets the migration adds (IIT-JEE Class 12 is ₹5,000)."""
    return BookSet.objects.get(kind=kind, class_level=class_level)


def make_book_order(user, book, quantity=1, number="PA-OLD001", unit_price=599):
    """An order of single books, as placed before books were sold only as sets (the line keeps its price)."""
    from orders.models import Order, OrderEvent, OrderItem

    price = Decimal(unit_price)
    order = Order.objects.create(order_number=number, user=user, idempotency_key=number, subtotal=price * quantity,
                                 shipping_fee=0, total=price * quantity, name="Old", whatsapp="9876543210",
                                 address="A", pin_code="751001", city="C")
    OrderItem.objects.create(order=order, book=book, title=book.title, unit_price=price, quantity=quantity)
    OrderEvent.objects.create(order=order, to_status="pending", actor=user)
    return order


def make_exam(n_questions=3, category="live", opens_in=timedelta(hours=1), length=timedelta(hours=3),
              duration=180, status="scheduled", **kw):
    now = timezone.now()
    exam = Exam.objects.create(
        title="JEE Main Mock 01", exam_type="jee_main", category=category, duration_minutes=duration,
        opens_at=now + opens_in if category == "live" else None,
        closes_at=now + opens_in + length if category == "live" else None,
        status=status, **kw,
    )
    for i in range(1, n_questions + 1):
        q = Question.objects.create(
            exam=exam, number=i, subject="Physics" if i % 2 else "Chemistry", topic=f"Topic {i % 2}",
            qtype="mcq", text=f"Question {i}", options=[{"id": x, "text": x.upper()} for x in "abcd"],
            marks=4, negative_marks=1,
        )
        QuestionKey.objects.create(question=q, correct_option="a", solution=f"SECRET-SOLUTION-{i}")
    return exam


def open_exam(exam, minutes_ago=1):
    """Move the window so the exam is open now (instead of waiting)."""
    now = timezone.now()
    length = exam.closes_at - exam.opens_at
    exam.opens_at = now - timedelta(minutes=minutes_ago)
    exam.closes_at = exam.opens_at + length
    exam.save(update_fields=["opens_at", "closes_at"])


def close_exam(exam):
    now = timezone.now()
    exam.opens_at = now - timedelta(hours=4)
    exam.closes_at = now - timedelta(seconds=1)
    exam.save(update_fields=["opens_at", "closes_at"])
