"""What an admin can do from the admin pages, end to end through the API and a real database.

Covers the admin actions no other test file reaches: students, orders, attempt extensions,
contact messages, chapters, the dashboard, uploads, and books in the new module-range format.
"""
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from books.models import Book
from core.models import AuditLog, ContactMessage
from exams import services as exam_services
from orders.models import Order

from .helpers import client_for, make_book, make_book_order, make_exam, make_user, open_exam
from .test_accounts_orders import DETAILS

API = "/api/v1/admin"


class AdminTestCase(TestCase):
    def setUp(self):
        self.admin_user = make_user("admin@example.com", role="admin")
        self.admin = client_for(self.admin_user)


class StudentPowerTests(AdminTestCase):
    def test_stopping_exams_keeps_the_student_signed_in(self):
        s = make_user("s@example.com")
        c = APIClient()
        token = c.post("/api/v1/auth/login", {"email": "s@example.com", "password": "Str0ng-pass!"}, format="json").data["access"]
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        pyq = make_exam(n_questions=1, category="pyq", status="published")

        r = self.admin.patch(f"{API}/students/{s.pk}", {"live_access_until": None, "practice_access_until": None}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(c.get("/api/v1/me").status_code, 200)  # still signed in
        self.assertEqual(c.post(f"/api/v1/exams/{pyq.pk}/start").data["error"]["code"], "no_access")
        self.assertTrue(AuditLog.objects.filter(action="student.update").exists())

    def test_accounts_cannot_be_switched_off_only_back_on(self):
        s = make_user("s@example.com")
        self.assertEqual(self.admin.patch(f"{API}/students/{s.pk}", {"is_active": False}, format="json").status_code, 400)
        s.is_active = False  # switched off before this rule
        s.save(update_fields=["is_active"])
        self.assertEqual(self.admin.patch(f"{API}/students/{s.pk}", {"is_active": True}, format="json").status_code, 200)
        s.refresh_from_db()
        self.assertTrue(s.is_active)

    def test_only_active_flag_can_change_and_admins_are_not_listed(self):
        s = make_user("s@example.com")
        self.admin.patch(f"{API}/students/{s.pk}", {"email": "evil@example.com", "full_name": "X"}, format="json")
        s.refresh_from_db()
        self.assertEqual((s.email, s.full_name), ("s@example.com", "s"))
        emails = [x["email"] for x in self.admin.get(f"{API}/students").data["results"]]
        self.assertEqual(emails, ["s@example.com"])
        self.assertEqual(self.admin.patch(f"{API}/students/{self.admin_user.pk}", {"is_active": False}, format="json").status_code, 404)


class OrderPowerTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        self.book = make_book()
        # An older single-book order, from before books were sold only as sets.
        self.order = make_book_order(make_user("s@example.com"), self.book, 2)

    def move(self, to):
        return self.admin.post(f"{API}/orders/{self.order.pk}/transition", {"to_status": to, "note": "ok"}, format="json")

    def test_full_delivery_path(self):
        for to in ["contacted", "confirmed", "packed", "shipped", "delivered"]:
            r = self.move(to)
            self.assertEqual(r.status_code, 200, (to, r.data))
            self.assertEqual(r.data["status"], to)
        self.assertEqual(self.order.events.count(), 6)  # placed, then five moves

    def test_wrong_moves_are_refused(self):
        self.assertEqual(self.move("shipped").status_code, 409)
        self.assertEqual(self.move("teleported").status_code, 400)
        self.move("cancelled")
        self.assertEqual(self.move("confirmed").status_code, 409)

    def test_mark_paid(self):
        r = self.admin.post(f"{API}/orders/{self.order.pk}/mark-paid", {"method": "upi_manual"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["payment_status"], "paid")
        self.assertTrue(AuditLog.objects.filter(action="order.mark_paid").exists())

    def test_unknown_order_is_not_found(self):
        self.assertEqual(self.admin.post(f"{API}/orders/999999/mark-paid", {}, format="json").status_code, 404)
        self.assertEqual(self.admin.post(f"{API}/orders/999999/transition", {"to_status": "confirmed"}, format="json").status_code, 404)

    def test_search_by_student_email(self):
        r = self.admin.get(f"{API}/orders", {"search": "s@example.com"})
        self.assertEqual([o["id"] for o in r.data["results"]], [self.order.pk])


class AttemptExtendTests(AdminTestCase):
    def setUp(self):
        super().setUp()
        exam = make_exam()
        student = make_user("s@example.com")
        exam_services.register(student, exam, {})
        open_exam(exam)
        self.attempt, _ = exam_services.start(student, exam)

    def extend(self, **body):
        return self.admin.post(f"{API}/attempts/{self.attempt.pk}/extend", body, format="json")

    def test_extend_adds_time(self):
        before = self.attempt.deadline
        r = self.extend(minutes=10)
        self.assertEqual(r.status_code, 200)
        self.attempt.refresh_from_db()
        self.assertGreaterEqual((self.attempt.deadline - before).total_seconds(), 600)

    def test_bad_minutes_get_a_clear_answer(self):
        for bad in [0, 121, "abc", None]:
            r = self.extend(minutes=bad)
            self.assertEqual(r.status_code, 400, bad)
            self.assertEqual(r.data["error"]["code"], "invalid")

    def test_unknown_attempt_is_not_found(self):
        r = self.admin.post(f"{API}/attempts/999999/extend", {"minutes": 5}, format="json")
        self.assertEqual(r.status_code, 404)


class ContactAndChapterTests(AdminTestCase):
    def test_contact_only_handled_can_change(self):
        m = ContactMessage.objects.create(name="Asha", email="a@example.com", message="Hello")
        r = self.admin.patch(f"{API}/contact-messages/{m.pk}", {"handled": True, "message": "changed"}, format="json")
        self.assertEqual(r.status_code, 200)
        m.refresh_from_db()
        self.assertTrue(m.handled)
        self.assertEqual(m.message, "Hello")
        self.assertEqual(self.admin.get(f"{API}/contact-messages", {"handled": "false"}).data["count"], 0)

    def test_chapters_show_on_the_book_page(self):
        from books.models import Chapter

        b = make_book()
        Chapter.objects.create(book=b, number=1, title="Motion")
        titles = [c["title"] for c in APIClient().get(f"/api/v1/books/{b.slug}/chapters").data]
        self.assertEqual(titles, ["Motion"])


class BookPowerTests(AdminTestCase):
    """Books in the new format: one book covers a range of modules in a series."""

    BOOK = {"title": "JEE Physics for Class 11", "slug": "jee-physics-class-11-modules-1-4", "category": "jee",
            "subject": "Physics", "series": "JEE Physics", "module": 1, "module_to": 4}

    def test_admin_list_has_every_book(self):
        # 100 hidden older books plus 5 on the store: the admin page must reach all of them.
        Book.objects.bulk_create([Book(title=f"Old {i}", slug=f"old-{i}", category="jee", is_active=False)
                                  for i in range(100)])
        for i in range(5):
            make_book(f"Zeta {i}")
        r = self.admin.get(f"{API}/books", {"page_size": 400})
        self.assertEqual(len(r.data["results"]), 105)

    def test_create_range_book_shows_in_shop(self):
        r = self.admin.post(f"{API}/books", self.BOOK, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        pub = APIClient().get(f"/api/v1/books/{self.BOOK['slug']}").data
        self.assertEqual((pub["module"], pub["module_to"], pub["series"]), (1, 4, "JEE Physics"))

    def test_last_module_before_first_is_refused(self):
        r = self.admin.post(f"{API}/books", {**self.BOOK, "module": 5, "module_to": 2}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_delete_hides_book_but_keeps_it_for_orders(self):
        b = self.admin.post(f"{API}/books", self.BOOK, format="json").data
        self.assertEqual(self.admin.delete(f"{API}/books/{b['id']}").status_code, 204)
        self.assertTrue(Book.objects.filter(pk=b["id"], is_active=False).exists())
        self.assertEqual(APIClient().get(f"/api/v1/books/{self.BOOK['slug']}").status_code, 404)
        self.assertIn(b["id"], [x["id"] for x in self.admin.get(f"{API}/books", {"page_size": 100}).data["results"]])

    def test_hidden_book_comes_back_when_reactivated(self):
        b = self.admin.post(f"{API}/books", self.BOOK, format="json").data
        self.admin.delete(f"{API}/books/{b['id']}")
        r = self.admin.patch(f"{API}/books/{b['id']}", {"is_active": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(APIClient().get(f"/api/v1/books/{self.BOOK['slug']}").status_code, 200)


class DashboardAndUploadTests(AdminTestCase):
    def test_dashboard_counts(self):
        make_user("s@example.com")
        ContactMessage.objects.create(name="Asha", email="a@example.com", message="Hi")
        d = self.admin.get(f"{API}/dashboard").data
        self.assertEqual((d["students"], d["contact_unhandled"]), (1, 1))

    @override_settings(CLOUDINARY_URL="")
    def test_upload_without_cloudinary_says_so(self):
        r = self.admin.post(f"{API}/uploads/sign", {"kind": "cover"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Cloudinary", r.data["error"]["message"])

    @override_settings(CLOUDINARY_URL="cloudinary://key123:secret456@democloud")
    def test_upload_signature_never_returns_the_secret(self):
        r = self.admin.post(f"{API}/uploads/sign", {"kind": "cover"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["folder"], "pinene/covers")
        self.assertNotIn("secret456", str(r.data))

    @override_settings(CLOUDINARY_URL="cloudinary://key123:secret456@democloud")
    def test_uploads_get_readable_names_that_never_repeat(self):
        sign = lambda label: self.admin.post(f"{API}/uploads/sign", {"kind": "team", "label": label}, format="json").data
        a, b = sign("Sneha Mohanty"), sign("Sneha Mohanty")
        self.assertRegex(a["public_id"], r"^sneha-mohanty-[a-z0-9]{6}$")
        self.assertNotEqual(a["public_id"], b["public_id"])
        self.assertRegex(sign("")["public_id"], r"^team-[a-z0-9]{6}$")
        # The signature covers the name, so the browser can't swap in another one.
        from core.cloudinary import sign as cl_sign
        params = {k: a[k] for k in ("folder", "public_id", "timestamp")}
        self.assertEqual(a["signature"], cl_sign(params, "secret456"))


class BookSetAdminTests(AdminTestCase):
    def test_admin_changes_price_but_not_which_set_it_is(self):
        from books.models import BookSet

        s = BookSet.objects.get(kind="neet", class_level=12)
        r = self.admin.patch(f"{API}/book-sets/{s.pk}", {"price": "5800", "kind": "jee", "class_level": 9}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        s.refresh_from_db()
        self.assertEqual((s.kind, s.class_level, str(s.price)), ("neet", 12, "5800.00"))
        self.assertTrue(AuditLog.objects.filter(action="bookset.update").exists())
        self.assertEqual(self.admin.patch(f"{API}/book-sets/{s.pk}", {"price": "0"}, format="json").status_code, 400)

    def test_sets_cannot_be_added_or_deleted_and_students_are_refused(self):
        from books.models import BookSet

        s = BookSet.objects.first()
        self.assertEqual(self.admin.delete(f"{API}/book-sets/{s.pk}").status_code, 405)
        self.assertEqual(self.admin.post(f"{API}/book-sets", {"kind": "jee", "class_level": 11}, format="json").status_code, 405)
        student = client_for(make_user("st@example.com"))
        self.assertEqual(student.patch(f"{API}/book-sets/{s.pk}", {"price": "1"}, format="json").status_code, 403)
        self.assertEqual(BookSet.objects.count(), 6)
