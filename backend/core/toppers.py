"""Weekly toppers: the cached public list."""
import logging

from django.core.cache import cache

from .models import ToppersWeek

log = logging.getLogger("toppers")

CACHE_KEY = "weekly_toppers:v1"
CACHE_SECONDS = 300
PREVIOUS_WEEKS = 8


def public_week(w: ToppersWeek) -> dict:
    """Only what visitors may see: date, stream, place, name and photo."""
    rows = list(w.toppers.all())
    return {
        "test_date": w.test_date.isoformat(),
        "jee": [{"place": t.place, "name": t.student_name, "photo_url": t.photo_url} for t in rows if t.stream == "jee"],
        "neet": [{"place": t.place, "name": t.student_name, "photo_url": t.photo_url} for t in rows if t.stream == "neet"],
    }


def public_toppers():
    """The latest published week, plus a few before it."""
    data = cache.get(CACHE_KEY)
    if data is None:
        weeks = [public_week(w) for w in ToppersWeek.objects.filter(status=ToppersWeek.Status.PUBLISHED)
                 .prefetch_related("toppers").order_by("-test_date")[: PREVIOUS_WEEKS + 1]]
        data = {"latest": weeks[0] if weeks else None, "previous": weeks[1:]}
        cache.set(CACHE_KEY, data, CACHE_SECONDS)
    return data


def clear_cache():
    cache.delete(CACHE_KEY)
