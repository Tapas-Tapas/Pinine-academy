"""
Pinene Academy backend settings.

Everything environment-specific comes from environment variables (see .env.example).
There are no insecure fallbacks: a missing DJANGO_SECRET_KEY stops the server.
"""
import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

# Load backend/.env in development if python-dotenv is installed (optional).
try:
    from dotenv import load_dotenv

    load_dotenv(BASE_DIR / ".env")
except ImportError:  # pragma: no cover
    pass


def env(name, default=None, required=False):
    value = os.environ.get(name, default)
    if required and not value:
        raise ImproperlyConfigured(f"Environment variable {name} is required")
    return value


def env_bool(name, default=False):
    return str(os.environ.get(name, default)).lower() in ("1", "true", "yes", "on")


def env_list(name, default=""):
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


SECRET_KEY = env("DJANGO_SECRET_KEY", required=True)
DEBUG = env_bool("DJANGO_DEBUG", False)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1" if DEBUG else "")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "core",
    "accounts",
    "books",
    "exams",
    "orders",
    "notices",
]
if DEBUG and env_list("CORS_ORIGINS"):
    INSTALLED_APPS.append("corsheaders")

MIDDLEWARE = [
    "core.middleware.RequestIDMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
if "corsheaders" in INSTALLED_APPS:
    # Development only: the production site and API share one origin.
    MIDDLEWARE.insert(1, "corsheaders.middleware.CorsMiddleware")
    CORS_ALLOWED_ORIGINS = env_list("CORS_ORIGINS")
    CORS_ALLOW_CREDENTIALS = True

ROOT_URLCONF = "pinene.urls"
WSGI_APPLICATION = "pinene.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

# PostgreSQL only. Example: postgres://pinene:password@localhost:5432/pinene
DATABASES = {
    "default": dj_database_url.parse(
        # 60 s reuse suits gunicorn's fixed workers. Set DB_CONN_MAX_AGE=0 with `runserver`,
        # which starts a thread per request and would otherwise leak one connection per thread.
        env("DATABASE_URL", required=True), conn_max_age=int(env("DB_CONN_MAX_AGE", "60")), conn_health_checks=True
    )
}
if DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":
    raise ImproperlyConfigured("DATABASE_URL must point to PostgreSQL")

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-in"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True  # stored as UTC (timestamptz), shown in IST

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
DATA_UPLOAD_MAX_MEMORY_SIZE = 3 * 1024 * 1024  # Excel imports are capped at 2 MB

# --- Django REST Framework ---------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ("accounts.authentication.SingleDeviceJWTAuthentication",),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "EXCEPTION_HANDLER": "core.exceptions.api_exception_handler",
    # Proxies in front of Django (nginx in production, Next.js in development). Request limits
    # then use the address the nearest proxy saw, not an X-Forwarded-For the visitor wrote
    # themselves. nginx sends one address, so this stays 1 on the server, Cloudflare or not.
    "NUM_PROXIES": int(env("TRUSTED_PROXY_COUNT", "1")),
    "DEFAULT_THROTTLE_CLASSES": ("core.throttles.ScopedThrottle",),
    "DEFAULT_THROTTLE_RATES": {
        "login": "10/min",
        "otp": "3/10min",
        "register": "10/hour",
        "contact": "5/hour",
        "orders": "10/hour",
        "autosave": "120/min",
        "exam_action": "30/min",
    },
}
# A real cache is needed for throttles to work across gunicorn workers.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(env("JWT_ACCESS_MINUTES", "15"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(env("JWT_REFRESH_DAYS", "7"))),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "UPDATE_LAST_LOGIN": True,
}
REFRESH_COOKIE_NAME = "pa_refresh"
REFRESH_COOKIE_PATH = "/api/v1/auth/"
REFRESH_COOKIE_SECURE = not DEBUG

# --- Security ------------------------------------------------------------------
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", not DEBUG)
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_HSTS_SECONDS = 0 if DEBUG else 60 * 60 * 24 * 30
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
ADMIN_URL_PATH = env("ADMIN_URL_PATH", "manage-pinene/")

# --- Email (Brevo / Resend / Amazon SES over SMTP) ---------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", "")
EMAIL_PORT = int(env("EMAIL_PORT", "587"))
EMAIL_HOST_USER = env("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = env("EMAIL_FROM", "Pinene Academy <no-reply@localhost>")

# --- App settings --------------------------------------------------------------
OTP_HMAC_KEY = env("OTP_HMAC_KEY", required=True)
OTP_TTL_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_SENDS_PER_HOUR = 5  # codes one email address can receive in an hour
GOOGLE_OAUTH_CLIENT_ID = env("GOOGLE_OAUTH_CLIENT_ID", "")
# Every book order opens WhatsApp to this number: digits with country code (91 then the 10-digit number).
OWNER_WHATSAPP_NUMBER = env("OWNER_WHATSAPP_NUMBER") or "919861247722"
FREE_DELIVERY_THRESHOLD = int(env("FREE_DELIVERY_THRESHOLD", "500"))
SHIPPING_FEE = int(env("SHIPPING_FEE", "49"))
EXAM_GRACE_SECONDS = 5
EXAM_START_JITTER_SECONDS = 10
SITE_URL = env("SITE_URL", "http://localhost:3000")

CLOUDINARY_URL = env("CLOUDINARY_URL", "")  # cloudinary://key:secret@cloud_name
# Folder for this site's uploads. Use another (e.g. pinene-dev) on your computer if it shares the account.
CLOUDINARY_FOLDER = env("CLOUDINARY_FOLDER", "pinene")
# The nightly clean_cloudinary run only reports unused files until this is true.
CLOUDINARY_CLEANUP_DELETE = env_bool("CLOUDINARY_CLEANUP_DELETE", False)

# --- Logging (JSON lines with request id) --------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"request_id": {"()": "core.middleware.RequestIDLogFilter"}},
    "formatters": {
        "json": {
            "()": "pythonjsonlogger.json.JsonFormatter",
            "format": "%(asctime)s %(levelname)s %(name)s %(message)s %(request_id)s",
        }
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "json", "filters": ["request_id"]}
    },
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", "INFO")},
    "loggers": {"django.db.backends": {"level": "WARNING"}},
}

SENTRY_DSN = env("SENTRY_DSN", "")
if SENTRY_DSN:  # pragma: no cover
    import sentry_sdk

    sentry_sdk.init(dsn=SENTRY_DSN, traces_sample_rate=0.0, send_default_pii=False)
