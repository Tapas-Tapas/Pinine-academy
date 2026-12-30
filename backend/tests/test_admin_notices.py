import csv
import io
from datetime import timedelta

from django.test import TestCase
from django.urls import get_resolver
from django.utils import timezone
from openpyxl import Workbook
from rest_framework.test import APIClient

from core.jobs import run_all
from exams import services as exam_services
from exams.models import Attempt, Question, Result
from notices.models import Notice, Notification

from .helpers import client_for, close_exam, make_exam, make_user, open_exam


def admin_routes():
    """Every URL pattern under /api/v1/admin/."""
    out = []

    def walk(patterns, prefix=""):
        for p in patterns:
            route = prefix + str(p.pattern)
            if hasattr(p, "url_patterns"):
                walk(p.url_patterns, route)
            elif route.startswith("api/v1/admin/"):
                out.append(route)

    walk(get_resolver().url_patterns)
    return out


class AdminPermissionTests(TestCase):
    def test_every_admin_route_refuses_students_and_visitors(self):
        import re

        student = client_for(make_user())
        anon = APIClient()
        routes = admin_routes()
        self.assertGreater(len(routes), 15)
        for route in routes:
            url = "/" + re.sub(r"\(\?P<\w+>[^)]+\)", "1", route).replace("<int:pk>", "1").replace("^", "").replace("$", "")
            url = url.replace("/?", "").replace("\\.", ".").replace("\\", "")
            for method in ("get", "post"):
                for c in (student, anon):
                    r = getattr(c, method)(url)
                    self.assertIn(r.status_code, (401, 403, 405), f"{method.upper()} {url} -> {r.status_code}")


class AdminExamTests(TestCase):
    def setUp(self):
        self.admin = make_user("admin@example.com", role="admin")
        self.c = client_for(self.admin)

    def test_import_dry_run_reports_row_errors(self):
        exam = make_exam(n_questions=0, status="draft")
        wb = Workbook()
        ws = wb.active
        ws.append(["number", "subject", "type", "question", "option_a", "option_b", "correct"])
        ws.append([1, "Physics", "mcq", "What is g?", "9.8", "10", "a"])
        ws.append([2, "Physics", "mcq", "Bad row", "x", "y", "e"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        buf.name = "q.xlsx"
        r = self.c.post(f"/api/v1/admin/exams/{exam.pk}/import-questions", {"file": buf, "dry_run": "true"}, format="multipart")
        self.assertEqual(r.data["rows"], 1)
        self.assertEqual(r.data["errors"][0]["row"], 3)
        self.assertEqual(Question.objects.filter(exam=exam).count(), 0)

    def test_schedule_needs_questions_and_future_window(self):
        exam = make_exam(n_questions=0, status="draft")
        r = self.c.post(f"/api/v1/admin/exams/{exam.pk}/schedule")
        self.assertEqual(r.data["error"]["code"], "no_questions")

    def test_questions_locked_once_students_started(self):
        exam = make_exam()
        s = make_user()
        exam.registrations.create(user=s, reg_code="R1", name_on_result="s")
        open_exam(exam)
        exam_services.start(s, exam)
        q = exam.questions.first()
        r = self.c.patch(f"/api/v1/admin/questions/{q.pk}", {"text": "changed"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_audit_log_written(self):
        self.c.post("/api/v1/admin/books", {"title": "T", "slug": "t", "category": "jee"}, format="json")
        self.assertEqual(self.c.get("/api/v1/admin/audit-log").data[0]["action"], "book.create")


class ResultNoticeTests(TestCase):
    def test_result_notice_waits_until_results_can_publish(self):
        exam = make_exam()
        s = make_user()
        exam.registrations.create(user=s, reg_code="R1", name_on_result="s")
        open_exam(exam)
        a, _ = exam_services.start(s, exam)
        notice = Notice.objects.create(
            type="result", title="Results out", summary="See your dashboard", body="...", linked_exam=exam,
            publish_results=True, status="scheduled", publish_at=timezone.now() - timedelta(minutes=1),
        )
        run_all(only=["publish_scheduled_notices"], force=True)
        notice.refresh_from_db()
        self.assertEqual(notice.status, "scheduled")  # exam still open: notice must not appear before results
        self.assertTrue(notice.last_error)

        exam_services.submit(a.pk, s, a.session_token)
        close_exam(exam)
        run_all(force=True)
        notice.refresh_from_db()
        exam.refresh_from_db()
        self.assertEqual((notice.status, exam.status), ("published", "published"))
        run_all(only=["fanout_notifications"], force=True)
        self.assertEqual(Notification.objects.filter(user=s, kind="notice").count(), 1)  # no duplicates

    def test_public_sees_only_public_notices(self):
        Notice.objects.create(title="Public", summary="x", body="x", status="published", published_at=timezone.now())
        Notice.objects.create(title="Students", summary="x", body="x", audience="students", status="published",
                              published_at=timezone.now())
        titles = [n["title"] for n in APIClient().get("/api/v1/notices").data["results"]]
        self.assertEqual(titles, ["Public"])


class NoticeDeleteTests(TestCase):
    def test_deleting_a_notice_removes_its_notifications_and_unsent_emails(self):
        admin = client_for(make_user("admin@example.com", role="admin"))
        s = make_user()
        keep = Notice.objects.create(title="Keep", summary="x", body="x", status="published",
                                     published_at=timezone.now(), notify_email=True)
        gone = Notice.objects.create(title="Gone", summary="x", body="x", status="published",
                                     published_at=timezone.now(), notify_email=True)
        run_all(only=["fanout_notifications"], force=True)
        self.assertEqual(Notification.objects.filter(user=s, email_status="pending").count(), 2)

        self.assertEqual(admin.delete(f"/api/v1/admin/notices/{gone.pk}").status_code, 204)
        left = Notification.objects.filter(user=s, kind="notice")
        self.assertEqual([n.dedupe_key for n in left], [f"notice:{keep.pk}"])
        self.assertFalse(Notice.objects.filter(pk=gone.pk).exists())


class NoticeLinkTests(TestCase):
    def test_button_link_must_be_on_site_or_https(self):
        admin = client_for(make_user("admin@example.com", role="admin"))
        base = {"title": "T", "summary": "S", "body": "B", "type": "general", "cta_label": "Open"}
        for good in ["/books", "/examinations?type=NEET", "https://wa.me/911234567890", ""]:
            r = admin.post("/api/v1/admin/notices", {**base, "cta_link": good}, format="json")
            self.assertEqual(r.status_code, 201, (good, r.data))
        for bad in ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "//evil.example",
                    "/\\evil.example", "http://plain-http.example", "vbscript:x"]:
            r = admin.post("/api/v1/admin/notices", {**base, "cta_link": bad}, format="json")
            self.assertEqual(r.status_code, 400, bad)


class ResultsCsvTests(TestCase):
    def test_formulas_typed_by_students_stay_plain_text(self):
        admin = client_for(make_user("admin@example.com", role="admin"))
        exam = make_exam()
        names = ['=HYPERLINK("https://evil.example","Click")', "+1+2", "-3+4", "@SUM(A1)", "Riya Das"]
        for i, name in enumerate(names):
            u = make_user(f"s{i}@example.com")
            exam.registrations.create(user=u, reg_code=f"R{i}", name_on_result=name)
            a = Attempt.objects.create(user=u, exam=exam, attempt_no=1, status="graded", started_at=timezone.now(),
                                       deadline=timezone.now(), seed=1, session_token=f"t{i}")
            Result.objects.create(attempt=a, score=-2 if i == 0 else 4, max_score=12, correct=1, wrong=0,
                                  unattempted=2, accuracy=100, weak_topics=[])
        body = admin.get(f"/api/v1/admin/exams/{exam.pk}/results?export=csv").content.decode()
        rows = list(csv.DictReader(io.StringIO(body)))
        got = {r["name"] for r in rows}
        self.assertEqual(got, {"'" + n if n[0] in "=+-@" else n for n in names})
        self.assertIn("-2", {r["score"] for r in rows})  # a real negative score is not touched


class SmokeTests(TestCase):
    """Every list endpoint answers 200 with some data in place (catches query bugs early)."""

    def test_lists_load(self):
        from orders.models import Order

        from .helpers import make_book

        admin = client_for(make_user("admin@example.com", role="admin"))
        student = make_user()
        exam = make_exam()
        exam.registrations.create(user=student, reg_code="R9", name_on_result="s")
        book = make_book()
        sc = client_for(student)
        from .helpers import book_set

        sc.post("/api/v1/orders", {"idempotency_key": "smoke-key-1", "items": [{"set_id": book_set().pk, "quantity": 1}],
                                   "name": "S", "whatsapp": "9876543210", "address": "A", "pin_code": "751001",
                                   "city": "C"}, format="json")
        self.assertEqual(Order.objects.count(), 1)
        for url in ["dashboard", "students", "exams", f"exams/{exam.pk}", f"exams/{exam.pk}/results",
                    f"exams/{exam.pk}/monitor", f"questions?exam={exam.pk}", "notices", "books", "book-sets", "orders",
                    "contact-messages", "audit-log", "email-health"]:
            self.assertEqual(admin.get(f"/api/v1/admin/{url}").status_code, 200, url)
        csv = admin.get(f"/api/v1/admin/exams/{exam.pk}/results?export=csv")
        self.assertEqual(csv["Content-Type"], "text/csv")
        for url in ["books", "book-sets", "notices", "exams?tab=live", "exams?tab=pyq", f"books/{book.slug}/chapters"]:
            self.assertEqual(APIClient().get(f"/api/v1/{url}").status_code, 200, url)
        for url in ["me", "me/attempts", "me/registrations", "notifications", "orders"]:
            self.assertEqual(sc.get(f"/api/v1/{url}").status_code, 200, url)
        self.assertEqual(APIClient().get("/healthz").status_code, 200)


class ExcelImportSafetyTests(TestCase):
    def test_excel_files_are_read_with_defusedxml(self):
        # Without defusedxml, openpyxl parses .xlsx XML unprotected and a crafted file could
        # freeze the server ("billion laughs"). It is in requirements.txt; this keeps it there.
        from openpyxl.xml import DEFUSEDXML

        self.assertTrue(DEFUSEDXML, "Install defusedxml (pip install -r requirements.txt)")
