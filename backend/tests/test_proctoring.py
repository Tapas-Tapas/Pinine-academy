"""Exam integrity: one signed-in device per student, one sitting per exam, server-enforced
proctoring warnings, and an admin's reset for a single student."""
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import AuditLog
from exams.models import Attempt, RetakePass

from .helpers import client_for, close_exam, make_exam, make_user, open_exam

PW = "Str0ng-pass!"


def device(email):
    """A fresh browser that signs in with the password and keeps its tokens."""
    c = APIClient()
    r = c.post("/api/v1/auth/login", {"email": email, "password": PW}, format="json")
    assert r.status_code == 200, r.data
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
    return c


class OneDeviceTests(TestCase):
    def setUp(self):
        self.student = make_user()

    def test_signing_in_on_a_second_device_signs_the_first_out(self):
        phone = device(self.student.email)
        self.assertEqual(phone.get("/api/v1/me").status_code, 200)
        laptop = device(self.student.email)
        r = phone.get("/api/v1/me")
        self.assertEqual((r.status_code, r.data["error"]["code"]), (401, "signed_in_elsewhere"))
        r = phone.post("/api/v1/auth/refresh")  # its refresh cookie can't revive it either
        self.assertEqual((r.status_code, r.data["error"]["code"]), (401, "signed_in_elsewhere"))
        self.assertEqual(laptop.get("/api/v1/me").status_code, 200)
        self.assertEqual(laptop.post("/api/v1/auth/refresh").status_code, 200)  # refresh keeps the session

    def test_log_out_ends_the_access_token_at_once(self):
        c = device(self.student.email)
        c.post("/api/v1/auth/logout")
        self.assertEqual(c.get("/api/v1/me").status_code, 401)

    def test_admins_may_use_several_devices(self):
        admin = make_user("a@example.com", role="admin")
        first = device(admin.email)
        device(admin.email)
        self.assertEqual(first.get("/api/v1/me").status_code, 200)

    def test_a_token_without_the_session_id_is_refused(self):
        from rest_framework_simplejwt.tokens import AccessToken

        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(self.student)}")
        self.assertEqual(c.get("/api/v1/me").status_code, 401)


class ExamIntegrityTests(TestCase):
    def setUp(self):
        self.student = make_user()
        self.c = client_for(self.student)
        self.pyq = make_exam(n_questions=2, category="pyq", status="published", result_mode="immediate", max_attempts=3)

    def start(self, exam=None):
        return self.c.post(f"/api/v1/exams/{(exam or self.pyq).pk}/start")

    def report(self, r, token=None, **counts):
        return self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/violation", counts, format="json",
                           HTTP_X_ATTEMPT_TOKEN=token or r.data["session_token"])

    def test_an_exam_can_be_taken_only_once(self):
        r = self.start()
        self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        r = self.start()
        self.assertEqual((r.status_code, r.data["error"]["code"]), (409, "already_attempted"))

    def test_two_warnings_then_the_server_submits(self):
        r = self.start()
        for n in (1, 2):
            out = self.report(r, tab_switches=n).data
            self.assertEqual((out["status"], out["tab_switches"], out["limit"]), ("in_progress", n, 2))
        out = self.report(r, tab_switches=3).data
        self.assertEqual(out["end_reason"], "tab_switch")
        a = Attempt.objects.get(pk=r.data["attempt_id"])
        self.assertIn(a.status, ("auto_submitted", "graded"))
        # Closed for good: no more answers, and no second sitting.
        s = self.c.put(f"/api/v1/attempts/{a.pk}/answers", {"answers": [{"question_id": r.data["questions"][0]["id"], "response": "a", "seq": 1}]},
                       format="json", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(s.status_code, 409)
        self.assertEqual(self.start().status_code, 409)

    def test_screenshots_count_separately_and_end_the_exam_too(self):
        r = self.start()
        self.report(r, tab_switches=2)
        self.report(r, screenshot_attempts=2)
        self.assertEqual(Attempt.objects.get(pk=r.data["attempt_id"]).status, "in_progress")
        self.assertEqual(self.report(r, screenshot_attempts=3).data["end_reason"], "screenshot")

    def test_counts_never_go_down_and_repeats_change_nothing(self):
        r = self.start()
        self.report(r, tab_switches=2)
        self.report(r, tab_switches=0)
        self.report(r, tab_switches=2)
        a = Attempt.objects.get(pk=r.data["attempt_id"])
        self.assertEqual((a.tab_switches, a.status), (2, "in_progress"))

    def test_heartbeat_carries_the_counts_too(self):
        r = self.start()
        out = self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/heartbeat", {"tab_switches": 3, "screenshot_attempts": 0},
                          format="json", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"]).data
        self.assertEqual(out["end_reason"], "tab_switch")

    def test_reports_need_the_attempt_owner_and_its_device(self):
        r = self.start()
        self.assertEqual(self.report(r, token="wrong", tab_switches=1).status_code, 409)
        other = client_for(make_user("s2@example.com"))
        x = other.post(f"/api/v1/attempts/{r.data['attempt_id']}/violation", {"tab_switches": 3}, format="json",
                       HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(x.status_code, 404)
        self.assertEqual(Attempt.objects.get(pk=r.data["attempt_id"]).tab_switches, 0)


class AdminResetTests(TestCase):
    def setUp(self):
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        self.student = make_user()
        self.c = client_for(self.student)

    def reset(self, exam, email=None, hours=24, client=None):
        return (client or self.admin).post(f"/api/v1/admin/exams/{exam.pk}/reset-student",
                                           {"email": email or self.student.email, "hours": hours}, format="json")

    def test_practice_test_can_be_taken_again_after_a_reset(self):
        pyq = make_exam(n_questions=2, category="pyq", status="published", result_mode="immediate")
        r = self.c.post(f"/api/v1/exams/{pyq.pk}/start")
        self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(self.reset(pyq).data["removed_attempts"], 1)
        self.assertEqual(self.c.post(f"/api/v1/exams/{pyq.pk}/start").status_code, 201)
        log = AuditLog.objects.get(action="exam.reset_student")
        self.assertEqual(log.before["attempts"][0]["status"], "graded")

    def test_absent_student_gets_a_personal_window_after_a_live_test_closes(self):
        live = make_exam(n_questions=2)
        self.c.post(f"/api/v1/exams/{live.pk}/register", {"name_on_result": "Aarav"}, format="json")
        close_exam(live)
        self.assertEqual(self.c.post(f"/api/v1/exams/{live.pk}/start").data["error"]["code"], "closed")
        self.assertIsNotNone(self.reset(live, hours=2).data["pass_until"])
        r = self.c.post(f"/api/v1/exams/{live.pk}/start")
        self.assertEqual(r.status_code, 201)
        a = Attempt.objects.get(pk=r.data["attempt_id"])
        self.assertGreater((a.deadline - a.started_at).total_seconds(), 170 * 60)  # full time, not cut by the window
        self.assertEqual(self.c.post(f"/api/v1/exams/{live.pk}/start").status_code, 200)  # same sitting, not a new one
        self.assertEqual(Attempt.objects.filter(exam=live).count(), 1)
        other = client_for(make_user("s2@example.com"))
        self.assertEqual(other.post(f"/api/v1/exams/{live.pk}/start").status_code, 403)  # nobody else gets in

    def test_a_pass_never_starts_a_test_early_and_none_after_results(self):
        live = make_exam(n_questions=2)
        self.c.post(f"/api/v1/exams/{live.pk}/register", {"name_on_result": "Aarav"}, format="json")
        self.assertEqual(self.reset(live).status_code, 200)  # still scheduled: the pass waits for the window
        self.assertEqual(self.c.post(f"/api/v1/exams/{live.pk}/start").data["error"]["code"], "not_open")
        live.status = "published"
        live.save(update_fields=["status"])
        self.assertEqual(self.reset(live).data["error"]["code"], "published")

    def test_only_admins_reset_and_only_students_are_reset(self):
        pyq = make_exam(n_questions=1, category="pyq", status="published")
        self.assertEqual(self.reset(pyq, client=self.c).status_code, 403)
        self.assertEqual(self.reset(pyq, email="admin@example.com").status_code, 404)
        self.assertEqual(self.reset(pyq, hours=500).status_code, 400)

    def test_live_reset_needs_a_registration(self):
        live = make_exam(n_questions=1)
        open_exam(live)
        self.assertEqual(self.reset(live).data["error"]["code"], "not_registered")


class OneSittingTests(TestCase):
    """Each student takes each test once; only an admin's reset gives another sitting."""

    def setUp(self):
        self.student = make_user()
        self.c = client_for(self.student)

    def submit(self, r):
        return self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])

    def test_every_kind_of_test_is_one_sitting_even_if_set_to_allow_more(self):
        for cat in ("pyq", "practice"):
            exam = make_exam(n_questions=1, category=cat, status="published", result_mode="immediate", max_attempts=5)
            self.submit(self.c.post(f"/api/v1/exams/{exam.pk}/start"))
            r = self.c.post(f"/api/v1/exams/{exam.pk}/start")
            self.assertEqual((r.status_code, r.data["error"]["code"]), (409, "already_attempted"), cat)
        live = make_exam(n_questions=1)
        self.c.post(f"/api/v1/exams/{live.pk}/register", {"name_on_result": "Aarav"}, format="json")
        open_exam(live)
        self.submit(self.c.post(f"/api/v1/exams/{live.pk}/start"))
        self.assertEqual(self.c.post(f"/api/v1/exams/{live.pk}/start").data["error"]["code"], "already_attempted")

    def test_an_auto_submitted_test_counts_as_taken(self):
        exam = make_exam(n_questions=1, category="pyq", status="published")
        r = self.c.post(f"/api/v1/exams/{exam.pk}/start")
        self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/violation", {"tab_switches": 3}, format="json",
                    HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(self.c.post(f"/api/v1/exams/{exam.pk}/start").data["error"]["code"], "already_attempted")

    def test_starting_again_before_submitting_continues_the_same_sitting(self):
        exam = make_exam(n_questions=1, category="pyq", status="published")
        first = self.c.post(f"/api/v1/exams/{exam.pk}/start")
        again = self.c.post(f"/api/v1/exams/{exam.pk}/start")
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.data["attempt_id"], again.data["attempt_id"])
        self.assertEqual(Attempt.objects.filter(exam=exam).count(), 1)

    def test_the_database_refuses_a_second_sitting(self):
        from django.db import IntegrityError, transaction
        from django.utils import timezone

        exam = make_exam(n_questions=1, category="pyq", status="published")
        r = self.c.post(f"/api/v1/exams/{exam.pk}/start")
        self.submit(r)
        a = Attempt.objects.get(pk=r.data["attempt_id"])
        with self.assertRaises(IntegrityError), transaction.atomic():
            Attempt.objects.create(user=self.student, exam=exam, attempt_no=1, started_at=timezone.now(),
                                   deadline=timezone.now() + (a.deadline - a.started_at), seed=1, session_token="x")


class ExamStudentListTests(TestCase):
    def test_admin_sees_each_students_standing_and_students_cannot(self):
        admin = client_for(make_user("admin@example.com", role="admin"))
        live = make_exam(n_questions=1)
        writer, absent = make_user("w@example.com"), make_user("a@example.com")
        for u in (writer, absent):
            client_for(u).post(f"/api/v1/exams/{live.pk}/register", {"name_on_result": u.email[0]}, format="json")
        open_exam(live)
        client_for(writer).post(f"/api/v1/exams/{live.pk}/start")
        rows = {r["email"]: r for r in admin.get(f"/api/v1/admin/exams/{live.pk}/students").data}
        self.assertEqual((rows["w@example.com"]["status"], rows["a@example.com"]["status"]), ("in_progress", "not_started"))
        self.assertEqual(client_for(writer).get(f"/api/v1/admin/exams/{live.pk}/students").status_code, 403)


class ResetOpensOneExamTests(TestCase):
    """A reset opens that one exam for that one student, even without general exam access."""

    def setUp(self):
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        self.student = make_user()  # no exam access
        self.student.live_access_until = self.student.practice_access_until = None
        self.student.save()
        self.c = client_for(self.student)
        self.a = make_exam(n_questions=1, category="pyq", status="published")
        self.b = make_exam(n_questions=1, category="pyq", status="published")

    def reset(self, exam, email=None):
        return self.admin.post(f"/api/v1/admin/exams/{exam.pk}/reset-student",
                               {"email": email or self.student.email, "hours": 24}, format="json")

    def start(self, exam):
        return self.c.post(f"/api/v1/exams/{exam.pk}/start")

    def test_only_the_reset_exam_opens(self):
        self.assertEqual(self.start(self.a).data["error"]["code"], "no_access")
        self.assertEqual(self.reset(self.a).status_code, 200)
        self.assertEqual(self.c.get("/api/v1/me").data["exam_passes"], [self.a.pk])
        r = self.start(self.a)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.start(self.b).data["error"]["code"], "no_access")  # other exams stay shut
        # The pass lasts through the sitting: answers save, then the sitting is over.
        save = self.c.put(f"/api/v1/attempts/{r.data['attempt_id']}/answers",
                          {"answers": [{"question_id": r.data["questions"][0]["id"], "response": "a", "seq": 1}]},
                          format="json", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(save.status_code, 200)
        self.c.post(f"/api/v1/attempts/{r.data['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=r.data["session_token"])
        self.assertEqual(self.start(self.a).data["error"]["code"], "already_attempted")

    def test_other_students_get_nothing(self):
        other = make_user("other@example.com")
        other.live_access_until = other.practice_access_until = None
        other.save()
        self.reset(self.a)
        self.assertEqual(client_for(other).post(f"/api/v1/exams/{self.a.pk}/start").data["error"]["code"], "no_access")

    def test_stop_exams_also_closes_the_reset_exam(self):
        self.reset(self.a)
        self.admin.patch(f"/api/v1/admin/students/{self.student.pk}",
                         {"live_access_until": None, "practice_access_until": None}, format="json")
        self.assertEqual(self.start(self.a).data["error"]["code"], "no_access")
