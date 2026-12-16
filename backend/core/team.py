"""About page team: the cached public list."""
from django.core.cache import cache

from .models import TeamMember

CACHE_KEY = "about_team:v1"
CACHE_SECONDS = 300


def public_team():
    """Visible members in the admin's order: only name, designation and photo."""
    data = cache.get(CACHE_KEY)
    if data is None:
        data = [
            {"id": m.id, "name": m.name, "designation": m.designation, "photo_url": m.photo_url}
            for m in TeamMember.objects.filter(is_visible=True).order_by("sort_order", "id")
        ]
        cache.set(CACHE_KEY, data, CACHE_SECONDS)
    return data


def clear_cache():
    cache.delete(CACHE_KEY)
