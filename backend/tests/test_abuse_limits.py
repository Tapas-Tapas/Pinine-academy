"""Request limits can't be dodged with a fake address, and one inbox can't be flooded with codes."""
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts import services
from core.exceptions import AppError

from .helpers import make_user


class ProxyAddressTests(TestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()

    def login(self, i, xff):
        return self.c.post(
            "/api/v1/auth/login", {"email": f"probe{i}@example.com", "password": "wrong-pass"},
            format="json", HTTP_X_FORWARDED_FOR=xff,
        )

    def test_fake_forwarded_address_does_not_reset_the_limit(self):
        # The visitor writes a new fake address each time; the proxy appends the real one.
        codes = [self.login(i, f"198.51.100.{i}, 203.0.113.7").status_code for i in range(11)]
        self.assertEqual(codes[:10], [401] * 10)
        self.assertEqual(codes[10], 429)

    def test_different_real_visitors_have_their_own_limit(self):
        for i in range(10):
            self.login(i, "203.0.113.7")
        self.assertEqual(self.login(99, "203.0.113.8").status_code, 401)


class CodeSendLimitTests(TestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()
        make_user("cap@example.com")

    def test_one_inbox_gets_at_most_five_codes_an_hour(self):
        for _ in range(5):
            services.issue_otp("cap@example.com", "login")
        with self.assertRaises(AppError) as e:
            services.issue_otp("CAP@example.com", "reset")
        self.assertEqual(e.exception.code, "otp_limit")
        self.assertEqual(len(mail.outbox), 5)

    def test_over_the_limit_reply_is_the_same_as_for_unknown_email(self):
        for _ in range(5):
            services.issue_otp("cap@example.com", "login")
        r = self.c.post("/api/v1/auth/otp/request", {"email": "cap@example.com", "purpose": "login"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data, {"status": "sent_if_account_exists"})
        self.assertEqual(len(mail.outbox), 5)

    def test_codes_already_sent_keep_working_after_the_limit(self):
        for _ in range(5):
            services.issue_otp("cap@example.com", "login")
        code = mail.outbox[-1].body.split("Your code is ")[1][:6]
        self.c.post("/api/v1/auth/otp/request", {"email": "cap@example.com", "purpose": "login"}, format="json")
        r = self.c.post("/api/v1/auth/otp/verify", {"email": "cap@example.com", "purpose": "login", "code": code}, format="json")
        self.assertEqual(r.status_code, 200)
