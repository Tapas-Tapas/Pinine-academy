from smtplib import SMTPDataError
from unittest import mock

from django.core import mail
from django.test import TestCase, override_settings

from notices.models import Notification
from notices.services import notify_user, send_pending_emails

from .helpers import client_for, make_user

LOCMEM = "django.core.mail.backends.locmem.EmailBackend"


@override_settings(EMAIL_BACKEND=LOCMEM, SITE_URL="https://pinene.example", DEFAULT_FROM_EMAIL="Pinene Academy <pineneacademy2022@gmail.com>")
class NoticeEmailTests(TestCase):
    def setUp(self):
        self.student = make_user()

    def test_email_comes_from_the_academy_and_links_to_the_notice(self):
        notify_user(self.student, "notice", "Mock test on Sunday", "Bring a pencil <b>and</b> your admit card.",
                    link="/notices/7", dedupe_key="n7", email=True)
        self.assertEqual(send_pending_emails(), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.from_email, "Pinene Academy <pineneacademy2022@gmail.com>")
        self.assertEqual(msg.to, [self.student.email])
        self.assertIn("https://pinene.example/notices/7", msg.body)
        html = msg.alternatives[0][0]
        self.assertIn('href="https://pinene.example/notices/7"', html)
        # Text from the notice is escaped, never run as HTML.
        self.assertIn("&lt;b&gt;and&lt;/b&gt;", html)
        self.assertEqual(Notification.objects.get().email_status, "sent")

    def test_gmail_daily_limit_keeps_emails_waiting_instead_of_failing_them(self):
        for i in range(3):
            notify_user(make_user(email=f"s{i + 2}@example.com"), "notice", "Hi", dedupe_key="n", email=True)
        err = SMTPDataError(550, b"5.4.5 Daily user sending limit exceeded.")
        with mock.patch("django.core.mail.EmailMultiAlternatives.send", side_effect=err):
            self.assertEqual(send_pending_emails(), 0)
        rows = Notification.objects.all()
        self.assertTrue(all(n.email_status == "pending" and n.email_attempts == 0 for n in rows))
        self.assertEqual(sum(1 for n in rows if n.email_next_try_at), 1)


@override_settings(EMAIL_BACKEND=LOCMEM, EMAIL_HOST="smtp.gmail.com")
class EmailTestEndpointTests(TestCase):
    def test_admin_gets_a_test_email_and_students_cannot_send_one(self):
        admin = make_user(email="boss@example.com", role="admin")
        r = client_for(admin).post("/api/v1/admin/email-test")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(mail.outbox[0].to, ["boss@example.com"])
        self.assertEqual(client_for(make_user()).post("/api/v1/admin/email-test").status_code, 403)

    def test_smtp_failure_explains_why(self):
        admin = make_user(email="boss@example.com", role="admin")
        with mock.patch("django.core.mail.send_mail", side_effect=OSError("535 Username and Password not accepted")):
            r = client_for(admin).post("/api/v1/admin/email-test")
        self.assertEqual(r.status_code, 502)
        self.assertIn("Password not accepted", r.json()["error"]["message"])


class ActivityFilterTests(TestCase):
    def test_filtering_by_kind_finds_entries_stored_under_the_full_model_name(self):
        from core.audit import audit

        admin = make_user(email="boss@example.com", role="admin")
        student = make_user()
        audit(admin, "student.update", student, after={"is_active": False})  # stored as "accounts.User"
        rows = client_for(admin).get("/api/v1/admin/audit-log?target_type=user").json()
        self.assertEqual([r["action"] for r in rows], ["student.update"])
        self.assertEqual(client_for(admin).get("/api/v1/admin/audit-log?target_type=book").json(), [])


class ResultsWaitingCountTests(TestCase):
    def test_a_live_test_past_its_end_counts_before_the_job_marks_it_closed(self):
        from datetime import timedelta

        from exams.models import Exam

        from .helpers import make_exam

        admin = make_user(email="boss@example.com", role="admin")
        exam = make_exam(opens_in=-timedelta(hours=5), length=timedelta(hours=3))
        Exam.objects.filter(pk=exam.pk).update(status=Exam.Status.SCHEDULED)  # the job hasn't run yet
        self.assertEqual(client_for(admin).get("/api/v1/admin/dashboard").json()["results_waiting"], 1)
        Exam.objects.filter(pk=exam.pk).update(status=Exam.Status.PUBLISHED)
        self.assertEqual(client_for(admin).get("/api/v1/admin/dashboard").json()["results_waiting"], 0)
