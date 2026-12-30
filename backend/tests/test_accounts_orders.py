import re

from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from orders.models import Order

from .helpers import book_set, client_for, make_book, make_book_order, make_user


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

    def test_refresh_without_cookie_is_quiet(self):
        # A visitor who never signed in: no 401 (it showed as a console error on every page).
        r = self.c.post("/api/v1/auth/refresh")
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data["access"])

    def test_bad_token_error_is_plain_text(self):
        r = self.c.get("/api/v1/me", HTTP_AUTHORIZATION="Bearer abc.def.ghi")
        self.assertEqual(r.status_code, 401)
        self.assertNotIn("ErrorDetail", r.data["error"]["message"])
        r = self.c.post("/api/v1/auth/login", "{bad", content_type="application/json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["message"], "The request body is not valid JSON.")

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
        self.b1 = make_book("Mastering Physics")
        self.jee12 = book_set("jee", 12)
        self.neet11 = book_set("neet", 11)

    def order(self, items, key="key-00000001", c=None, **extra):
        return (c or self.c).post("/api/v1/orders", {"idempotency_key": key, "items": items, **DETAILS, **extra}, format="json")

    @override_settings(OWNER_WHATSAPP_NUMBER="910000000000")
    def test_server_prices_and_free_delivery(self):
        r = self.order([{"set_id": self.jee12.pk, "quantity": 1}, {"set_id": self.neet11.pk, "quantity": 1}],
                       total="1", discount="9999", price="1")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["total"], "10500.00")
        self.assertEqual(r.data["shipping_fee"], "0.00")
        self.assertIn("wa.me/910000000000", r.data["whatsapp_url"])
        self.assertEqual(r.data["status"], "pending")
        self.assertEqual(sorted(i["book_set_id"] for i in r.data["items"]), sorted([self.jee12.pk, self.neet11.pk]))
        # Fewer than 10 sets: the whole amount is paid in advance.
        self.assertFalse(r.data["is_bulk"])
        self.assertEqual(r.data["advance_due"], "10500.00")
        self.assertIn("(100%)", r.data["whatsapp_message"])

    def test_bulk_order_pays_75_percent_in_advance(self):
        r = self.order([{"set_id": self.jee12.pk, "quantity": 7}, {"set_id": self.neet11.pk, "quantity": 3}])
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["total"], "51500.00")
        self.assertTrue(r.data["is_bulk"])
        self.assertEqual(r.data["advance_due"], "38625")
        self.assertIn("₹12,875 on delivery", r.data["whatsapp_message"])

    def test_single_books_are_refused(self):
        r = self.order([{"book_id": self.b1.pk, "quantity": 1}])
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["code"], "sets_only")
        self.assertEqual(Order.objects.count(), 0)

    def test_hidden_set_is_refused(self):
        self.jee12.is_active = False
        self.jee12.save()
        r = self.order([{"set_id": self.jee12.pk, "quantity": 1}])
        self.assertEqual(r.data["error"]["code"], "set_unavailable")

    def test_same_key_same_order(self):
        r1 = self.order([{"set_id": self.jee12.pk, "quantity": 1}])
        r2 = self.order([{"set_id": self.jee12.pk, "quantity": 2}])
        self.assertEqual(r1.data["order_number"], r2.data["order_number"])
        self.assertEqual(Order.objects.count(), 1)

    def test_too_many_sets_rejected(self):
        r = self.order([{"set_id": self.jee12.pk, "quantity": 501}])
        self.assertEqual(r.status_code, 400)

    def test_unverified_cannot_order(self):
        c = client_for(make_user("u@example.com", verified=False))
        self.assertEqual(self.order([{"set_id": self.jee12.pk, "quantity": 1}], c=c).status_code, 403)

    def test_public_set_price_list(self):
        r = APIClient().get("/api/v1/book-sets")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 6)
        self.assertEqual({(s["kind"], s["class_level"], s["price"]) for s in r.data if s["class_level"] == 12},
                         {("jee", 12, "5000.00"), ("neet", 12, "5500.00")})

    def test_set_order_confirms_without_stock(self):
        from orders import services

        admin = make_user("admin@example.com", role="admin")
        num = self.order([{"set_id": self.jee12.pk, "quantity": 2}]).data["order_number"]
        order = Order.objects.get(order_number=num)
        self.assertEqual(services.transition(order.pk, "confirmed", admin).status, "confirmed")
        self.assertEqual(services.transition(order.pk, "cancelled", admin).status, "cancelled")

    def test_older_single_book_order_still_moves(self):
        """Orders of single books from before sets keep working, and keep the price they were placed at."""
        from orders import services

        admin = make_user("admin@example.com", role="admin")
        order = make_book_order(self.student, self.b1, 2)
        self.assertEqual(services.transition(order.pk, "confirmed", admin).status, "confirmed")
        self.assertEqual(services.transition(order.pk, "confirmed", admin).status, "confirmed")  # repeated click
        self.assertEqual(services.transition(order.pk, "cancelled", admin).status, "cancelled")
        self.assertEqual(str(Order.objects.get(pk=order.pk).total), "1198.00")

    def test_student_sees_only_own_orders_and_cancels_pending_only(self):
        num = self.order([{"set_id": self.jee12.pk, "quantity": 1}]).data["order_number"]
        other = client_for(make_user("o@example.com"))
        self.assertEqual(other.get(f"/api/v1/orders/{num}").status_code, 404)
        self.assertEqual(self.c.post(f"/api/v1/orders/{num}/cancel").data["status"], "cancelled")
