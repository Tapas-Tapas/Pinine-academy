"""Account rules: email OTP, login lockout, Google sign-in, token cookies."""
import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from core.exceptions import AppError

from .models import EmailOTP, User
from .sessions import SIGNED_IN_ELSEWHERE, one_device, session_matches  # noqa: F401 (used by views)

log = logging.getLogger(__name__)


LOGIN_FAIL_LIMIT = 5
LOGIN_LOCK_SECONDS = 15 * 60


# ---------- OTP ----------------------------------------------------------------
def _hash(email, purpose, code):
    msg = f"{email.lower()}|{purpose}|{code}".encode()
    return hmac.new(settings.OTP_HMAC_KEY.encode(), msg, hashlib.sha256).hexdigest()


def issue_otp(email, purpose):
    """Create a 6-digit code and email it. Older unused codes for the same purpose stop working."""
    email = email.strip().lower()
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = timezone.now()
    with transaction.atomic():
        # Per inbox, whatever address the requests come from: stops inbox flooding, and
        # caps the guesses an attacker gets (each new code allows OTP_MAX_ATTEMPTS more).
        sent = EmailOTP.objects.filter(email=email, created_at__gte=now - timedelta(hours=1)).count()
        if sent >= settings.OTP_SENDS_PER_HOUR:
            log.warning("otp_send_limit", extra={"purpose": purpose})
            raise AppError("otp_limit", "Too many codes sent to this email. Try again in an hour.", 429)
        EmailOTP.objects.filter(email=email, purpose=purpose, consumed_at__isnull=True).update(consumed_at=now)
        EmailOTP.objects.create(
            email=email,
            purpose=purpose,
            code_hash=_hash(email, purpose, code),
            expires_at=now + timedelta(minutes=settings.OTP_TTL_MINUTES),
        )
    subjects = {
        "verify": "Your Pinene Academy verification code",
        "login": "Your Pinene Academy sign-in code",
        "reset": "Reset your Pinene Academy password",
    }
    body = (
        f"Your code is {code}\n\n"
        f"It works for {settings.OTP_TTL_MINUTES} minutes. If you did not ask for it, ignore this email.\n\n"
        "Pinene Academy"
    )
    try:
        send_mail(subjects[purpose], body, None, [email], fail_silently=False)
    except Exception:
        # Never log the code. The student can ask for a new one.
        log.exception("otp_email_failed", extra={"purpose": purpose})
        raise AppError("email_failed", "We could not send the email. Try again in a minute.", 503)


def check_otp(email, purpose, code):
    """Consume a valid code or raise. At most OTP_MAX_ATTEMPTS guesses per code."""
    email = email.strip().lower()
    error = None
    with transaction.atomic():
        otp = (
            EmailOTP.objects.select_for_update()
            .filter(email=email, purpose=purpose, consumed_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if not otp or otp.expires_at < timezone.now():
            error = AppError("otp_invalid", "This code has expired. Ask for a new one.")
        elif otp.attempts >= settings.OTP_MAX_ATTEMPTS:
            error = AppError("otp_locked", "Too many wrong tries. Ask for a new code.")
        elif not hmac.compare_digest(otp.code_hash, _hash(email, purpose, str(code).strip())):
            otp.attempts += 1
            otp.save(update_fields=["attempts"])  # committed: the raise happens after the block
            left = settings.OTP_MAX_ATTEMPTS - otp.attempts
            error = AppError("otp_wrong", f"That code is not right. {left} tries left.")
        else:
            otp.consumed_at = timezone.now()
            otp.save(update_fields=["consumed_at"])
    if error:
        raise error


# ---------- Password login with lockout -----------------------------------------
def _fail_key(email):
    return f"login-fail:{email.lower()}"


def authenticate_password(email, password):
    email = email.strip().lower()
    fails = cache.get(_fail_key(email), 0)
    if fails >= LOGIN_FAIL_LIMIT:
        raise AppError("login_locked", "Too many wrong passwords. Try again in 15 minutes or sign in with an email code.", 429)
    user = User.objects.filter(email=email).first()
    if not user or not user.has_usable_password() or not user.check_password(password):
        cache.set(_fail_key(email), fails + 1, LOGIN_LOCK_SECONDS)
        # Same message whether or not the account exists.
        raise AppError("login_failed", "Email or password is not right.", 401)
    if not user.is_active:
        raise AppError("account_disabled", "This account is disabled. Contact us for help.", 403)
    cache.delete(_fail_key(email))
    return user


# ---------- Google sign-in --------------------------------------------------------
def google_user(id_token_str, details=None):
    """Sign in with a Google ID token. An existing account with the same Google id or
    email is signed in (and linked). A new account is created only when `details`
    carries the class, target exam and consent that email sign-up also asks for;
    otherwise `google_details_needed` tells the site to ask for them and try again."""
    details = details or {}
    if not settings.GOOGLE_OAUTH_CLIENT_ID:
        raise AppError("google_disabled", "Google sign-in is not set up.", 503)
    from google.auth.transport import requests as g_requests
    from google.oauth2 import id_token

    try:
        info = id_token.verify_oauth2_token(id_token_str, g_requests.Request(), settings.GOOGLE_OAUTH_CLIENT_ID)
    except ValueError:
        raise AppError("google_invalid", "Google sign-in failed. Try again.", 401)
    if not info.get("email_verified"):
        raise AppError("google_unverified", "Your Google email is not verified.", 401)
    email, sub = info["email"].lower(), info["sub"]
    with transaction.atomic():
        user = User.objects.select_for_update().filter(google_sub=sub).first()
        if not user:
            user = User.objects.select_for_update().filter(email=email).first()
            if user:
                user.google_sub = sub
                if not user.email_verified:
                    # Nobody ever proved they own this inbox, so the password may belong to
                    # someone who signed up with this email first. Google just proved the
                    # owner: drop that password (they can set one later with "Forgot password").
                    user.set_unusable_password()
                    log.warning("google_link_dropped_unverified_password", extra={"user": user.pk})
            else:
                name = info.get("name", "")[:120]
                if not (details.get("student_class") and details.get("target_exam") and details.get("consent")):
                    raise AppError(
                        "google_details_needed",
                        "Tell us your class and exam to finish creating your account.",
                        400,
                        {"email": email, "full_name": name},
                    )
                user = User(
                    email=email,
                    google_sub=sub,
                    full_name=name,
                    student_class=details["student_class"],
                    target_exam=details["target_exam"],
                    parental_consent_at=timezone.now(),
                )
                user.set_unusable_password()
        user.email_verified = True
        user.save()
    if not user.is_active:
        raise AppError("account_disabled", "This account is disabled. Contact us for help.", 403)
    return user


# ---------- Tokens -------------------------------------------------------------
def end_all_sessions(user):
    """Blacklist every refresh token this user holds and change the session id, so no device
    stays signed in: for students even unexpired access tokens stop working at once."""
    User.objects.filter(pk=user.pk).update(session_id=secrets.token_hex(16))
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    live = OutstandingToken.objects.filter(user=user, expires_at__gt=timezone.now()).exclude(blacklistedtoken__isnull=False)
    n = len(BlacklistedToken.objects.bulk_create([BlacklistedToken(token=t) for t in live], ignore_conflicts=True))
    log.info("sessions_ended", extra={"user": user.pk, "count": n})
    return n


def issue_tokens(response, user, new_session=True):
    """A sign-in starts a new session (signing a student's other device out); a refresh keeps it."""
    if new_session or not user.session_id:
        user.session_id = secrets.token_hex(16)
        User.objects.filter(pk=user.pk).update(session_id=user.session_id)
        if one_device(user):
            log.info("session_started", extra={"user": user.pk})
    refresh = RefreshToken.for_user(user)
    refresh["sid"] = user.session_id  # copied into each access token made from it
    set_refresh_cookie(response, str(refresh))
    response.data["access"] = str(refresh.access_token)
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    return response


def set_refresh_cookie(response, token):
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite="Strict",
        path=settings.REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response):
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=settings.REFRESH_COOKIE_PATH, samesite="Strict")
