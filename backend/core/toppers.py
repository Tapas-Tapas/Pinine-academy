"""Weekly toppers: the cached public list and removing photos from Cloudinary."""
import hashlib
import logging
import time
from urllib.parse import urlparse

import requests
from django.conf import settings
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


def destroy_photo(public_id: str) -> bool:
    """Delete an image from Cloudinary. Best effort: failures are logged, not raised,
    because the database change has already happened."""
    if not public_id or not settings.CLOUDINARY_URL:
        return False
    u = urlparse(settings.CLOUDINARY_URL)
    ts = int(time.time())
    to_sign = f"public_id={public_id}&timestamp={ts}{u.password}"
    try:
        r = requests.post(
            f"https://api.cloudinary.com/v1_1/{u.hostname}/image/destroy",
            data={"public_id": public_id, "timestamp": ts, "api_key": u.username,
                  "signature": hashlib.sha1(to_sign.encode()).hexdigest()},
            timeout=10,
        )
        ok = r.ok and r.json().get("result") in ("ok", "not found")
    except (requests.RequestException, ValueError):
        ok = False
    if not ok:
        log.warning("topper photo not removed from Cloudinary", extra={"public_id": public_id})
    return ok
