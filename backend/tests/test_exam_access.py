"""Exam access: admins give students weekend (live) and practice (PYQ / chapter) access until a date.
Everyone can browse tests; only students with the right access, still in date, can take them."""
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AuditLog

from .helpers import client_for, make_exam, make_user, open_exam

STUDENTS = "/api/v1/admin/students"


def today():
    return timezone.localdate()


class TakingTestsTests(TestCase):
    def setUp(self):
        self.live = make_exam(n_questions=2)
        self.pyq = make_exam(n_questions=2, category="pyq", status="published", max_attempts=3)
        self.student = make_user(exam_access=False)
        self.c = client_for(self.student)

    def register(self):
        return self.c.post(f"/api/v1/exams/{self.live.pk}/register", {"name_on_result": "Aarav"}, format="json")

    def start(self, exam):
        return self.c.post(f"/api/v1/exams/{exam.pk}/start")

    def give(self, **dates):
        # The test client keeps this user object, so change it (a real request reloads the user).
        for k, v in dates.items():
            setattr(self.student, k, v)
        self.student.save()

    def test_without_access_tests_can_be_seen_but_not_taken(self):
        self.assertEqual(APIClient().get("/api/v1/exams").status_code, 200)
        self.assertEqual(self.c.get(f"/api/v1/exams/{self.live.pk}").status_code, 200)
        r = self.register()
        self.assertEqual((r.status_code, r.data["error"]["code"]), (403, "no_access"))
        self.assertIn("weekend live tests", r.data["error"]["message"])
        r = self.start(self.pyq)
        self.assertEqual((r.status_code, r.data["error"]["code"]), (403, "no_access"))
        self.assertIn("PYQ papers and chapter tests", r.data["error"]["message"])

    def test_each_kind_of_access_opens_only_its_own_tests(self):
        self.give(live_access_until=today() + timedelta(days=30))
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.start(self.pyq).status_code, 403)
        self.give(live_access_until=None, practice_access_until=today() + timedelta(days=30))
        self.assertEqual(self.start(self.pyq).status_code, 201)
        open_exam(self.live)
        self.assertEqual(self.start(self.live).status_code, 403)  # registered earlier, but live access is gone

    def test_access_lasts_through_its_last_day(self):
        self.give(practice_access_until=today())
        self.assertEqual(self.start(self.pyq).status_code, 201)
        self.student.attempts.update(status="submitted", submitted_at=timezone.now())
        self.give(practice_access_until=today() - timedelta(days=1))
        self.assertEqual(self.start(self.pyq).status_code, 403)

    def test_stopping_access_also_stops_a_test_under_way(self):
        self.give(practice_access_until=today())
        r = self.start(self.pyq)
        self.assertEqual(r.status_code, 201)
        aid, tok = r.data["attempt_id"], r.data["session_token"]
        qid = r.data["questions"][0]["id"]
        self.give(practice_access_until=None)
        # No continuing, no saving, no heartbeat.
        self.assertEqual(self.start(self.pyq).data["error"]["code"], "no_access")
        save = self.c.put(f"/api/v1/attempts/{aid}/answers", {"answers": [{"question_id": qid, "response": "a", "seq": 1}]},
                          format="json", HTTP_X_ATTEMPT_TOKEN=tok)
        self.assertEqual((save.status_code, save.data["error"]["code"]), (403, "no_access"))
        beat = self.c.post(f"/api/v1/attempts/{aid}/heartbeat", {}, format="json", HTTP_X_ATTEMPT_TOKEN=tok)
        self.assertEqual(beat.data["error"]["code"], "no_access")
        # Access back: the same attempt continues (one sitting per test).
        self.give(practice_access_until=today())
        self.assertEqual(self.start(self.pyq).status_code, 200)

    def test_admins_can_try_any_test(self):
        admin = client_for(make_user("admin@example.com", role="admin"))
        self.assertEqual(admin.post(f"/api/v1/exams/{self.pyq.pk}/start").status_code, 201)

    def test_students_cannot_give_themselves_access(self):
        self.c.patch("/api/v1/me", {"live_access_until": "2030-01-01", "practice_access_until": "2030-01-01"}, format="json")
        self.student.refresh_from_db()
        self.assertIsNone(self.student.live_access_until)
        self.assertIsNone(self.student.practice_access_until)
        me = self.c.get("/api/v1/me").data
        self.assertIn("live_access_until", me)


class AdminAccessTests(TestCase):
    def setUp(self):
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        self.a = make_user("a@example.com", exam_access=False)
        self.b = make_user("b@example.com", exam_access=False)

    def test_admin_sets_and_removes_one_students_access(self):
        until = (today() + timedelta(days=30)).isoformat()
        r = self.admin.patch(f"{STUDENTS}/{self.a.pk}", {"live_access_until": until}, format="json")
        self.assertEqual((r.status_code, r.data["live_access_until"], r.data["practice_access_until"]), (200, until, None))
        row = AuditLog.objects.get(action="student.update")
        self.assertEqual((row.before["live_access_until"], row.after["live_access_until"]), (None, until))
        r = self.admin.patch(f"{STUDENTS}/{self.a.pk}", {"live_access_until": None}, format="json")
        self.assertIsNone(r.data["live_access_until"])

    def test_dates_must_be_from_today_to_five_years_ahead(self):
        for bad in [today() - timedelta(days=1), today() + timedelta(days=6 * 366)]:
            r = self.admin.patch(f"{STUDENTS}/{self.a.pk}", {"practice_access_until": bad.isoformat()}, format="json")
            self.assertEqual(r.status_code, 400, bad)
        r = self.admin.patch(f"{STUDENTS}/{self.a.pk}", {"practice_access_until": today().isoformat()}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_grant_access_to_many_students_at_once(self):
        until = today() + timedelta(days=365)
        admin_user = User.objects.get(email="admin@example.com")
        r = self.admin.post(f"{STUDENTS}/grant-access", {"ids": [self.a.pk, self.b.pk, admin_user.pk], "kind": "both",
                                                         "until": until.isoformat()}, format="json")
        self.assertEqual((r.status_code, r.data["updated"]), (200, 2))  # admins are not students: left alone
        for s in (self.a, self.b):
            s.refresh_from_db()
            self.assertEqual((s.live_access_until, s.practice_access_until), (until, until))
        row = AuditLog.objects.get(action="student.grant_access")
        self.assertEqual(row.after["student_ids"], sorted([self.a.pk, self.b.pk]))
        r = self.admin.post(f"{STUDENTS}/grant-access", {"ids": [self.a.pk], "kind": "live", "until": None}, format="json")
        self.a.refresh_from_db()
        self.assertEqual((self.a.live_access_until, self.a.practice_access_until), (None, until))

    def test_bad_bulk_requests_are_refused(self):
        for body in [{"ids": [], "kind": "live", "until": None},
                     {"ids": [self.a.pk], "kind": "everything", "until": None},
                     {"ids": [self.a.pk], "kind": "live", "until": (today() - timedelta(days=1)).isoformat()}]:
            self.assertEqual(self.admin.post(f"{STUDENTS}/grant-access", body, format="json").status_code, 400, body)

    def test_filter_students_by_access(self):
        User.objects.filter(pk=self.a.pk).update(live_access_until=today())
        User.objects.filter(pk=self.b.pk).update(practice_access_until=today() - timedelta(days=1))  # ended
        emails = lambda q: {s["email"] for s in self.admin.get(f"{STUDENTS}?access={q}").data["results"]}
        self.assertEqual(emails("live"), {"a@example.com"})
        self.assertEqual(emails("practice"), set())
        self.assertEqual(emails("none"), {"b@example.com"})

    def test_only_admins_manage_access(self):
        student = client_for(make_user())
        self.assertEqual(student.post(f"{STUDENTS}/grant-access", {"ids": [self.a.pk], "kind": "live",
                                                                   "until": today().isoformat()}, format="json").status_code, 403)
