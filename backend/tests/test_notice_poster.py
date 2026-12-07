from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from notices.models import Notice

from .helpers import client_for, make_user

IMG = "https://res.cloudinary.com/demo/image/upload/pinene/notices/poster.jpg"


def notice(title, **kw):
    defaults = dict(summary="s", body="b", status="published", published_at=timezone.now())
    defaults.update(kw)
    return Notice.objects.create(title=title, **defaults)


class NoticePosterTests(TestCase):
    def setUp(self):
        self.c = client_for(make_user("admin@example.com", role="admin"))

    def test_home_flag_needs_an_image(self):
        r = self.c.post("/api/v1/admin/notices", {"title": "T", "summary": "s", "body": "b", "show_on_home": True}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("show_on_home", r.json()["error"]["fields"])

        n = notice("With poster", image_url=IMG)
        r = self.c.patch(f"/api/v1/admin/notices/{n.id}", {"show_on_home": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        r = self.c.patch(f"/api/v1/admin/notices/{n.id}", {"image_url": ""}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_home_poster_is_newest_public_published_one(self):
        now = timezone.now()
        notice("Older pinned", image_url=IMG, show_on_home=True, pinned=True, published_at=now - timezone.timedelta(days=2))
        notice("Newest", image_url=IMG, show_on_home=True, published_at=now)
        notice("Draft", image_url=IMG, show_on_home=True, status="draft", published_at=None)
        notice("Students only", image_url=IMG, show_on_home=True, audience="students", published_at=now + timezone.timedelta(minutes=1))
        notice("No home flag", image_url=IMG, published_at=now + timezone.timedelta(minutes=2))

        r = APIClient().get("/api/v1/notices?show_on_home=true")
        items = r.json().get("results", r.json())
        self.assertEqual([n["title"] for n in items], ["Newest", "Older pinned"])
        self.assertEqual(items[0]["image_url"], IMG)
