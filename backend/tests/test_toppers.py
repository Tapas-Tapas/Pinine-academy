from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import AuditLog, ToppersWeek, WeeklyTopper

from .helpers import client_for, make_user

BASE = "/api/v1/admin/weekly-toppers"


def last_sunday(weeks_back=0):
    d = timezone.localdate()
    return d - timedelta(days=(d.weekday() + 1) % 7 + 7 * weeks_back)


def rows(*names_jee, neet=()):
    out = [{"stream": "jee", "place": i + 1, "student_name": n} for i, n in enumerate(names_jee)]
    out += [{"stream": "neet", "place": i + 1, "student_name": n} for i, n in enumerate(neet)]
    return out


class WeeklyToppersTests(TestCase):
    def setUp(self):
        cache.clear()
        self.c = client_for(make_user("admin@example.com", role="admin"))
        self.anon = APIClient()

    def week(self, weeks_back=0):
        r = self.c.post(BASE, {"test_date": str(last_sunday(weeks_back))}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()

    def save(self, w, toppers, token=None):
        return self.c.patch(f"{BASE}/{w['id']}", {"toppers": toppers, "updated_at": token or w["updated_at"]}, format="json")

    def public(self):
        return self.anon.get("/api/v1/weekly-toppers").json()

    def test_date_must_be_a_past_or_current_sunday_and_unique(self):
        monday = last_sunday() + timedelta(days=1)
        self.assertEqual(self.c.post(BASE, {"test_date": str(monday)}, format="json").status_code, 400)
        self.assertEqual(self.c.post(BASE, {"test_date": str(last_sunday() + timedelta(days=7))}, format="json").status_code, 400)
        self.week()
        self.assertEqual(self.c.post(BASE, {"test_date": str(last_sunday())}, format="json").status_code, 400)

    def test_save_places_and_publish_needs_permission(self):
        w = self.week()
        r = self.save(w, rows("Aarav", "Ishaan", "Kabir", neet=("Priya", "Sana")))
        self.assertEqual(r.status_code, 200, r.content)
        w = r.json()
        self.assertEqual(len(w["toppers"]), 5)
        self.assertEqual(self.public()["latest"], None)  # still a draft
        self.assertEqual(self.c.post(f"{BASE}/{w['id']}/publish").status_code, 400)
        r = self.c.post(f"{BASE}/{w['id']}/publish", {"permission_confirmed": True}, format="json")
        self.assertEqual(r.status_code, 200)
        latest = self.public()["latest"]
        self.assertEqual([t["name"] for t in latest["jee"]], ["Aarav", "Ishaan", "Kabir"])
        self.assertEqual([t["name"] for t in latest["neet"]], ["Priya", "Sana"])
        self.assertEqual(set(latest["jee"][0]), {"place", "name", "photo_url"})

    def test_cannot_publish_an_empty_week(self):
        w = self.week()
        r = self.c.post(f"{BASE}/{w['id']}/publish", {"permission_confirmed": True}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_db_rejects_published_without_permission_and_bad_places(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            ToppersWeek.objects.create(test_date=last_sunday(), status="published")
        w = ToppersWeek.objects.create(test_date=last_sunday())
        with self.assertRaises(IntegrityError), transaction.atomic():
            WeeklyTopper.objects.create(week=w, stream="jee", place=4, student_name="X")
        WeeklyTopper.objects.create(week=w, stream="jee", place=1, student_name="X")
        with self.assertRaises(IntegrityError), transaction.atomic():
            WeeklyTopper.objects.create(week=w, stream="jee", place=1, student_name="Y")

    def test_rejects_duplicate_place_bad_place_and_blank_name(self):
        w = self.week()
        dup = [{"stream": "jee", "place": 1, "student_name": "A"}, {"stream": "jee", "place": 1, "student_name": "B"}]
        self.assertEqual(self.save(w, dup).status_code, 400)
        self.assertEqual(self.save(w, [{"stream": "jee", "place": 4, "student_name": "A"}]).status_code, 400)
        self.assertEqual(self.save(w, [{"stream": "jee", "place": 1, "student_name": "  "}]).status_code, 400)
        self.assertEqual(self.save(w, [{"stream": "neet", "place": 1, "student_name": "A", "photo_url": "https://x/y.jpg"}]).status_code, 400)

    def test_stale_save_is_refused(self):
        w = self.week()
        self.assertEqual(self.save(w, rows("Aarav")).status_code, 200)
        self.assertEqual(self.save(w, rows("Someone")).status_code, 409)

    def test_latest_published_first_and_previous_weeks(self):
        old, new = self.week(1), self.week(0)
        for w, name in ((old, "Old"), (new, "New")):
            w = self.save(w, rows(name)).json()
            self.c.post(f"{BASE}/{w['id']}/publish", {"permission_confirmed": True}, format="json")
        data = self.public()
        self.assertEqual(data["latest"]["jee"][0]["name"], "New")
        self.assertEqual([p["jee"][0]["name"] for p in data["previous"]], ["Old"])
        self.c.post(f"{BASE}/{new['id']}/unpublish")
        self.assertEqual(self.public()["latest"]["jee"][0]["name"], "Old")  # cache cleared

    def test_published_week_cannot_be_emptied(self):
        w = self.save(self.week(), rows("Aarav")).json()
        w = self.c.post(f"{BASE}/{w['id']}/publish", {"permission_confirmed": True}, format="json").json()
        self.assertEqual(self.save(w, []).status_code, 400)

    @override_settings(CLOUDINARY_URL="cloudinary://key:secret@d")
    @mock.patch("core.cloudinary.destroy")
    def test_replaced_and_deleted_photos_are_removed(self, destroy):
        w = self.week()
        url = "https://res.cloudinary.com/d/image/upload/v1/pinene/toppers/{}.jpg"
        with_photo = [{"stream": "jee", "place": 1, "student_name": "A", "photo_public_id": "pinene/toppers/p1", "photo_url": url.format("p1")},
                      {"stream": "neet", "place": 1, "student_name": "B", "photo_public_id": "pinene/toppers/p2", "photo_url": url.format("p2")}]
        w = self.save(w, with_photo).json()
        with self.captureOnCommitCallbacks(execute=True):
            w = self.save(w, [with_photo[1]]).json()  # A removed
        destroy.assert_called_once_with(("image", "pinene/toppers/p1"))
        destroy.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.c.delete(f"{BASE}/{w['id']}").status_code, 204)
        destroy.assert_called_once_with(("image", "pinene/toppers/p2"))
        row = AuditLog.objects.get(action="toppers_week.delete")
        self.assertNotIn("B", str(row.before.get("students")))
        self.assertFalse(WeeklyTopper.objects.exists())

    def test_audit_written(self):
        w = self.save(self.week(), rows("Aarav")).json()
        self.c.post(f"{BASE}/{w['id']}/publish", {"permission_confirmed": True}, format="json")
        actions = set(AuditLog.objects.values_list("action", flat=True))
        self.assertTrue({"toppers_week.create", "toppers_week.update", "toppers_week.publish"} <= actions)

    def test_students_cannot_manage_toppers(self):
        student = client_for(make_user())
        self.assertEqual(student.get(BASE).status_code, 403)
        self.assertEqual(student.post(BASE, {"test_date": str(last_sunday())}, format="json").status_code, 403)
