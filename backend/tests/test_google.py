from unittest import mock

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User

from .helpers import make_user

URL = "/api/v1/auth/google"
VERIFY = "google.oauth2.id_token.verify_oauth2_token"


def google_info(email="g@example.com", sub="google-sub-1", verified=True):
    return {"email": email, "sub": sub, "email_verified": verified, "name": "Gita Student"}


@override_settings(GOOGLE_OAUTH_CLIENT_ID="test-client.apps.googleusercontent.com")
class GoogleSignInTests(TestCase):
    def setUp(self):
        self.c = APIClient()

    def post(self, **extra):
        return self.c.post(URL, {"id_token": "token", **extra}, format="json")

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="")
    def test_disabled_without_client_id(self):
        r = self.post()
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.data["error"]["code"], "google_disabled")

    def test_bad_token_is_refused(self):
        with mock.patch(VERIFY, side_effect=ValueError("bad")):
            r = self.post()
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.data["error"]["code"], "google_invalid")

    def test_unverified_google_email_is_refused(self):
        with mock.patch(VERIFY, return_value=google_info(verified=False)):
            r = self.post()
        self.assertEqual(r.status_code, 401)
        self.assertFalse(User.objects.filter(email="g@example.com").exists())

    def test_new_user_must_give_class_exam_and_consent_first(self):
        with mock.patch(VERIFY, return_value=google_info()):
            r = self.post()
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["code"], "google_details_needed")
        self.assertEqual(r.data["error"]["fields"]["email"], "g@example.com")
        self.assertFalse(User.objects.filter(email="g@example.com").exists())

        with mock.patch(VERIFY, return_value=google_info()):
            r = self.post(student_class="11", target_exam="neet", consent=False)
        self.assertEqual(r.data["error"]["code"], "google_details_needed")
        self.assertFalse(User.objects.filter(email="g@example.com").exists())

    def test_new_user_created_with_details(self):
        with mock.patch(VERIFY, return_value=google_info()):
            r = self.post(student_class="11", target_exam="neet", consent=True)
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.data)
        self.assertIn("pa_refresh", r.cookies)
        u = User.objects.get(email="g@example.com")
        self.assertEqual((u.student_class, u.target_exam, u.google_sub), ("11", "neet", "google-sub-1"))
        self.assertTrue(u.email_verified)
        self.assertIsNotNone(u.parental_consent_at)
        self.assertFalse(u.has_usable_password())

        # Next time the Google id alone signs in.
        with mock.patch(VERIFY, return_value=google_info()):
            r = self.post()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(User.objects.filter(email="g@example.com").count(), 1)

    def test_existing_email_account_is_linked(self):
        u = make_user(email="g@example.com")
        with mock.patch(VERIFY, return_value=google_info(email="G@Example.com")):
            r = self.post()
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db()
        self.assertEqual(u.google_sub, "google-sub-1")
        self.assertTrue(u.has_usable_password())

    def test_unverified_account_loses_its_password_when_google_links_it(self):
        # Someone else signed up with this email and a password of their own but never verified it.
        # When the real owner signs in with Google, that password must stop working.
        u = make_user(email="g@example.com", verified=False, password="Attacker-pw-1!")
        with mock.patch(VERIFY, return_value=google_info()):
            self.assertEqual(self.post().status_code, 200)
        u.refresh_from_db()
        self.assertTrue(u.email_verified)
        self.assertFalse(u.has_usable_password())
        r = self.c.post("/api/v1/auth/login", {"email": "g@example.com", "password": "Attacker-pw-1!"}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_disabled_account_is_refused(self):
        make_user(email="g@example.com", is_active=False)
        with mock.patch(VERIFY, return_value=google_info()):
            r = self.post()
        self.assertEqual(r.status_code, 403)
