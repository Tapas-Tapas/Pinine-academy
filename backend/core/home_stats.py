"""Numbers for the home page band: counted from the database, typed by the
admin, or hidden. The public result is cached for a few minutes so the home
page never runs these counts on every visit."""
from django.contrib.auth import get_user_model
from django.core.cache import cache

from .models import HomeStat

CACHE_KEY = "home_stats:v1"
CACHE_SECONDS = 300


def live_counts():
    from books.models import Book
    from exams.models import Attempt, Exam

    User = get_user_model()
    return {
        HomeStat.Key.STUDENTS: User.objects.filter(role="student", is_active=True, email_verified=True).count(),
        HomeStat.Key.TESTS_TAKEN: Attempt.objects.exclude(status=Attempt.Status.IN_PROGRESS).count(),
        HomeStat.Key.BOOKS: Book.objects.filter(is_active=True).count(),
        HomeStat.Key.PAPERS: Exam.objects.filter(category=Exam.Category.PYQ).exclude(status=Exam.Status.DRAFT).count(),
    }


def rounded(n: int) -> str:
    """Round down so the number stays true and doesn't change every hour:
    87 -> "87", 1,237 -> "1,200+", 23,950 -> "23,000+", 1,25,000 -> "1.2 lakh+"."""
    if n < 100:
        return str(n)
    if n < 1_000:
        step = 10
    elif n < 10_000:
        step = 100
    elif n < 100_000:
        step = 1_000
    else:
        lakhs = int(n / 10_000) / 10  # one decimal, rounded down
        return f"{lakhs:g} lakh+"
    return f"{n // step * step:,}+"


def describe(stat: HomeStat, count: int):
    """What the band shows for this stat, or None when it is hidden."""
    if stat.mode == HomeStat.Mode.HIDDEN:
        return None
    if stat.mode == HomeStat.Mode.CUSTOM:
        return stat.custom_value
    if count < max(stat.show_from, 1):
        return None
    return rounded(count)


def public_stats():
    cached = cache.get(CACHE_KEY)
    if cached is not None:
        return cached
    counts = live_counts()
    items = []
    for s in HomeStat.objects.all():
        value = describe(s, counts.get(s.key, 0))
        if value:
            items.append({"key": s.key, "value": value, "label": s.label})
    cache.set(CACHE_KEY, items, CACHE_SECONDS)
    return items


def clear_cache():
    cache.delete(CACHE_KEY)
