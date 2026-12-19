"""About page team: admins add, order and hide people; visitors see the visible ones in order."""
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from core.models import AuditLog, TeamMember

from .helpers import client_for, make_user

API = "/api/v1/admin/team"
PHOTO = {"photo_public_id": "pinene/team/a1", "photo_url": "https://res.cloudinary.com/demo/image/upload/pinene/team/a1.jpg"}


class TeamTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = client_for(make_user("admin@example.com", role="admin"))

    def add(self, name, designation="Teacher", **extra):
        r = self.admin.post(API, {"name": name, "designation": designation, **extra}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def public(self):
        return APIClient().get("/api/v1/team").data

    def test_visitors_see_visible_members_in_order(self):
        a = self.add("Ananya", "Founder and Director", **PHOTO)
        b = self.add("Rakesh", "Head of Chemistry")
        c = self.add("Sneha", "Head of Biology")
        self.admin.patch(f"{API}/{b['id']}", {"is_visible": False}, format="json")

        team = self.public()
        self.assertEqual([m["name"] for m in team], ["Ananya", "Sneha"])
        self.assertEqual(set(team[0]), {"id", "name", "designation", "photo_url"})
        self.assertEqual(team[0]["photo_url"], PHOTO["photo_url"])

        r = self.admin.post(f"{API}/reorder", {"ids": [c["id"], b["id"], a["id"]]}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([m["name"] for m in self.public()], ["Sneha", "Ananya"])
        self.assertTrue(AuditLog.objects.filter(action="teammember.reorder").exists())

    def test_reorder_must_list_every_member_once(self):
        a = self.add("Ananya")
        self.add("Rakesh")
        self.assertEqual(self.admin.post(f"{API}/reorder", {"ids": [a["id"]]}, format="json").status_code, 409)
        self.assertEqual(self.admin.post(f"{API}/reorder", {"ids": [a["id"], a["id"]]}, format="json").status_code, 409)

    def test_name_designation_and_photo_are_checked(self):
        self.assertEqual(self.admin.post(API, {"name": " ", "designation": "x"}, format="json").status_code, 400)
        self.assertEqual(self.admin.post(API, {"name": "A", "designation": ""}, format="json").status_code, 400)
        r = self.admin.post(API, {"name": "A", "designation": "B", "photo_public_id": "x", "photo_url": "https://evil.example.com/a.jpg"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.admin.post(API, {"name": "A", "designation": "B", "photo_url": PHOTO["photo_url"]}, format="json")
        self.assertEqual(r.status_code, 400)

    @override_settings(CLOUDINARY_URL="cloudinary://key:secret@demo")
    def test_replacing_or_deleting_removes_old_photo(self):
        m = self.add("Ananya", **PHOTO)
        with mock.patch("core.cloudinary.destroy") as destroy, self.captureOnCommitCallbacks(execute=True):
            self.admin.patch(f"{API}/{m['id']}", {"photo_public_id": "pinene/team/a2",
                                                  "photo_url": "https://res.cloudinary.com/demo/image/upload/pinene/team/a2.jpg"}, format="json")
        destroy.assert_called_once_with(("image", "pinene/team/a1"))
        with mock.patch("core.cloudinary.destroy") as destroy, self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin.delete(f"{API}/{m['id']}").status_code, 204)
        destroy.assert_called_once_with(("image", "pinene/team/a2"))
        self.assertEqual(self.public(), [])

    def test_public_list_updates_after_changes(self):
        self.assertEqual(self.public(), [])  # cached empty list
        self.add("Ananya")
        self.assertEqual(len(self.public()), 1)

    def test_only_admins_manage_the_team(self):
        student = client_for(make_user("s@example.com"))
        self.assertEqual(student.post(API, {"name": "A", "designation": "B"}, format="json").status_code, 403)
        self.assertEqual(student.get(API).status_code, 403)
        self.assertFalse(TeamMember.objects.exists())
