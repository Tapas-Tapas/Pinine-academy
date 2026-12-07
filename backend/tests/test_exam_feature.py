from django.test import TestCase
from rest_framework.test import APIClient

from core.models import AuditLog
from exams.models import Exam

from .helpers import client_for, close_exam, make_exam, make_user


class ExamFeatureTests(TestCase):
    def setUp(self):
        self.c = client_for(make_user("admin@example.com", role="admin"))

    def feature(self, exam, on):
        return self.c.post(f"/api/v1/admin/exams/{exam.id}/feature", {"on": on}, format="json")

    def test_pinning_one_test_unpins_the_other(self):
        a, b = make_exam(n_questions=1), make_exam(n_questions=1)
        self.assertEqual(self.feature(a, True).status_code, 200)
        r = self.feature(b, True)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["featured_on_home"])
        self.assertEqual(list(Exam.objects.filter(featured_on_home=True).values_list("id", flat=True)), [b.id])
        self.assertTrue(AuditLog.objects.filter(action="exam.feature", target_id=str(b.id)).exists())

        self.assertEqual(self.feature(b, False).status_code, 200)
        self.assertFalse(Exam.objects.filter(featured_on_home=True).exists())

    def test_refuses_drafts_closed_and_non_live_tests(self):
        self.assertEqual(self.feature(make_exam(n_questions=1, status="draft"), True).status_code, 409)
        closed = make_exam(n_questions=1)
        close_exam(closed)
        self.assertEqual(self.feature(closed, True).status_code, 409)
        self.assertEqual(self.feature(make_exam(n_questions=1, category="pyq", status="live"), True).status_code, 400)
        self.assertEqual(self.c.post(f"/api/v1/admin/exams/{closed.id}/feature", {"on": "yes"}, format="json").status_code, 400)
        self.assertFalse(Exam.objects.filter(featured_on_home=True).exists())

    def test_edit_cannot_set_the_flag_and_public_list_shows_it(self):
        exam = make_exam(n_questions=1)
        self.c.patch(f"/api/v1/admin/exams/{exam.id}", {"featured_on_home": True}, format="json")
        exam.refresh_from_db()
        self.assertFalse(exam.featured_on_home)

        self.feature(exam, True)
        rows = APIClient().get("/api/v1/exams?tab=live").json()
        rows = rows.get("results", rows)
        self.assertTrue(next(r for r in rows if r["id"] == exam.id)["featured_on_home"])

    def test_students_cannot_pin(self):
        exam = make_exam(n_questions=1)
        r = client_for(make_user()).post(f"/api/v1/admin/exams/{exam.id}/feature", {"on": True}, format="json")
        self.assertEqual(r.status_code, 403)
