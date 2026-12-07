import re

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from books.models import Book
from orders.models import Order

from .helpers import client_for, make_book, make_user


def last_code():
    return re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)


class AccountTests(TestCase):
    def setUp(self):
        self.c = APIClient()

    def register(self, email="new@example.com"):
        return self.c.post("/api/v1/auth/register", {
            "email": email, "password": "Str0ng-pass!", "full_name": "New Student", "student_class": "12",
            "target_exam": "jee", "consent": True,
        }, format="json")

    def test_register_sends_code_and_only_verify_signs_in(self):
        r = self.register()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["next"], "verify_email")
        self.assertNotIn("access", r.data)
        self.assertNotIn("pa_refresh", r.cookies)
        self.assertFalse(User.objects.get(email="new@example.com").email_verified)
        r = self.c.post("/api/v1/auth/otp/verify", {"email": "new@example.com", "purpose": "verify", "code": last_code()}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.data)
        self.assertIn("pa_refresh", r.cookies)
        self.assertTrue(User.objects.get(email="new@example.com").email_verified)

    def test_unverified_password_login_refused_and_sends_code(self):
        make_user("u@example.com", verified=False)
        r = self.c.post("/api/v1/auth/login", {"email": "u@example.com", "password": "Str0ng-pass!"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data["error"]["code"], "email_not_verified")
        self.assertNotIn("pa_refresh", r.cookies)
        self.assertEqual(mail.outbox[-1].to, ["u@example.com"])
        r = self.c.post("/api/v1/auth/otp/verify", {"email": "u@example.com", "purpose": "verify", "code": last_code()}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.c.post("/api/v1/auth/login", {"email": "u@example.com", "password": "Str0ng-pass!"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_unverified_wrong_password_says_nothing_about_verification(self):
        make_user("u2@example.com", verified=False)
        r = self.c.post("/api/v1/auth/login", {"email": "u2@example.com", "password": "wrong-pass"}, format="json")
        self.assertEqual(r.data["error"]["code"], "login_failed")
        self.assertEqual(len(mail.outbox), 0)

    def test_refresh_refused_for_unverified_account(self):
        u = make_user("r@example.com")
        self.c.post("/api/v1/auth/login", {"email": "r@example.com", "password": "Str0ng-pass!"}, format="json")
        User.objects.filter(pk=u.pk).update(email_verified=False)
        r = self.c.post("/api/v1/auth/refresh")
        self.assertEqual(r.status_code, 401)

    def test_duplicate_email_any_case(self):
        self.register("Dup@Example.com")
        self.assertEqual(self.register("dup@example.COM").status_code, 409)

    def test_wrong_code_counts_and_locks(self):
        self.register()
        for _ in range(5):
            self.c.post("/api/v1/auth/otp/verify", {"email": "new@example.com", "purpose": "verify", "code": "000000"}, format="json")
        r = self.c.post("/api/v1/auth/otp/verify", {"email": "new@example.com", "purpose": "verify", "code": last_code()}, format="json")
        self.assertEqual(r.data["error"]["code"], "otp_locked")

    def test_otp_request_same_reply_for_unknown_email(self):
        r = self.c.post("/api/v1/auth/otp/request", {"email": "nobody@example.com", "purpose": "login"}, format="json")
        self.assertEqual(r.data, {"status": "sent_if_account_exists"})
        self.assertEqual(len(mail.outbox), 0)

    def test_login_lockout_after_five_failures(self):
        make_user("l@example.com")
        for _ in range(5):
            self.c.post("/api/v1/auth/login", {"email": "l@example.com", "password": "nope-nope"}, format="json")
        r = self.c.post("/api/v1/auth/login", {"email": "l@example.com", "password": "Str0ng-pass!"}, format="json")
        self.assertEqual(r.data["error"]["code"], "login_locked")

    def test_refresh_token_works_once(self):
        make_user("t@example.com")
        self.c.post("/api/v1/auth/login", {"email": "t@example.com", "password": "Str0ng-pass!"}, format="json")
        old = self.c.cookies["pa_refresh"].value
        self.assertEqual(self.c.post("/api/v1/auth/refresh").status_code, 200)
        self.c.cookies["pa_refresh"] = old
        self.assertEqual(self.c.post("/api/v1/auth/refresh").status_code, 401)

    def test_password_reset_with_email_code(self):
        make_user("p@example.com")
        self.c.post("/api/v1/auth/otp/request", {"email": "p@example.com", "purpose": "reset"}, format="json")
        r = self.c.post("/api/v1/auth/password/reset-confirm",
                        {"email": "p@example.com", "code": last_code(), "new_password": "N3w-strong-pass"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.c.post("/api/v1/auth/login", {"email": "p@example.com", "password": "N3w-strong-pass"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_password_reset_signs_out_other_devices(self):
        make_user("p@example.com")
        other = APIClient()  # e.g. a stolen session on another device
        other.post("/api/v1/auth/login", {"email": "p@example.com", "password": "Str0ng-pass!"}, format="json")
        self.c.post("/api/v1/auth/otp/request", {"email": "p@example.com", "purpose": "reset"}, format="json")
        r = self.c.post("/api/v1/auth/password/reset-confirm",
                        {"email": "p@example.com", "code": last_code(), "new_password": "N3w-strong-pass"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(other.post("/api/v1/auth/refresh").status_code, 401)
        # signing in again afterwards works normally
        r = self.c.post("/api/v1/auth/login", {"email": "p@example.com", "password": "N3w-strong-pass"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.c.post("/api/v1/auth/refresh").status_code, 200)


DETAILS = {"name": "Aarav", "whatsapp": "+91 98765 43210", "address": "Flat 12, Green Park", "pin_code": "751001",
           "city": "Bhubaneswar"}


class OrderTests(TestCase):
    def setUp(self):
        self.student = make_user()
        self.c = client_for(self.student)
        self.b1 = make_book("Mastering Physics", 599, 699, stock=5)
        self.b2 = make_book("Organic Chemistry", 649, 749, stock=1)

    def order(self, items, key="key-00000001", c=None, **extra):
        return (c or self.c).post("/api/v1/orders", {"idempotency_key": key, "items": items, **DETAILS, **extra}, format="json")

    @override_settings(OWNER_WHATSAPP_NUMBER="910000000000")
    def test_server_prices_and_free_delivery(self):
        r = self.order([{"book_id": self.b1.pk, "quantity": 1}, {"book_id": self.b2.pk, "quantity": 1}],
                       total="1", discount="9999", price="1")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["total"], "1248.00")
        self.assertEqual(r.data["shipping_fee"], "0.00")
        self.assertIn("wa.me/910000000000", r.data["whatsapp_url"])
        self.assertEqual(r.data["status"], "pending")

    def test_shipping_below_threshold(self):
        cheap = make_book("Small Book", 200, 250, stock=3)
        r = self.order([{"book_id": cheap.pk, "quantity": 1}])
        self.assertEqual(r.data["total"], "249.00")

    def test_same_key_same_order(self):
        r1 = self.order([{"book_id": self.b1.pk, "quantity": 1}])
        r2 = self.order([{"book_id": self.b1.pk, "quantity": 2}])
        self.assertEqual(r1.data["order_number"], r2.data["order_number"])
        self.assertEqual(Order.objects.count(), 1)

    def test_out_of_stock_rejected(self):
        r = self.order([{"book_id": self.b2.pk, "quantity": 2}])
        self.assertEqual(r.data["error"]["code"], "out_of_stock")

    def test_unverified_cannot_order(self):
        c = client_for(make_user("u@example.com", verified=False))
        self.assertEqual(self.order([{"book_id": self.b1.pk, "quantity": 1}], c=c).status_code, 403)

    def test_confirm_takes_stock_cancel_returns_it(self):
        from orders import services

        admin = make_user("admin@example.com", role="admin")
        num = self.order([{"book_id": self.b1.pk, "quantity": 2}]).data["order_number"]
        order = Order.objects.get(order_number=num)
        services.transition(order.pk, "confirmed", admin)
        self.assertEqual(Book.objects.get(pk=self.b1.pk).stock, 3)
        services.transition(order.pk, "confirmed", admin)  # repeated click
        self.assertEqual(Book.objects.get(pk=self.b1.pk).stock, 3)
        services.transition(order.pk, "cancelled", admin)
        self.assertEqual(Book.objects.get(pk=self.b1.pk).stock, 5)

    def test_student_sees_only_own_orders_and_cancels_pending_only(self):
        num = self.order([{"book_id": self.b1.pk, "quantity": 1}]).data["order_number"]
        other = client_for(make_user("o@example.com"))
        self.assertEqual(other.get(f"/api/v1/orders/{num}").status_code, 404)
        self.assertEqual(self.c.post(f"/api/v1/orders/{num}/cancel").data["status"], "cancelled")
