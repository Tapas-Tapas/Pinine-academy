from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import SimpleRouter

from accounts.views import MeView
from books.views import BookViewSet
from core import admin_api
from core.views import ContactView, healthz, home_stats, team_list, toppers_list
from exams.views import ExamViewSet
from notices.views import NoticeViewSet, NotificationReadView, NotificationsView
from orders.views import OrderViewSet


class Router(SimpleRouter):
    """Accepts URLs with or without a trailing slash."""

    def __init__(self):
        super().__init__()
        self.trailing_slash = "/?"


public = Router()
public.register("books", BookViewSet, basename="books")
public.register("notices", NoticeViewSet, basename="notices")
public.register("exams", ExamViewSet, basename="exams")
public.register("orders", OrderViewSet, basename="orders")

adm = Router()
adm.register("students", admin_api.StudentViewSet, basename="admin-students")
adm.register("exams", admin_api.ExamAdminViewSet, basename="admin-exams")
adm.register("questions", admin_api.QuestionAdminViewSet, basename="admin-questions")
adm.register("notices", admin_api.NoticeAdminViewSet, basename="admin-notices")
adm.register("books", admin_api.BookAdminViewSet, basename="admin-books")
adm.register("chapters", admin_api.ChapterAdminViewSet, basename="admin-chapters")
adm.register("orders", admin_api.OrderAdminViewSet, basename="admin-orders")
adm.register("contact-messages", admin_api.ContactAdminViewSet, basename="admin-contact")
adm.register("weekly-toppers", admin_api.WeeklyToppersAdminViewSet, basename="admin-weekly-toppers")
adm.register("team", admin_api.TeamAdminViewSet, basename="admin-team")

admin_urls = [
    path("dashboard", admin_api.DashboardView.as_view()),
    path("attempts/<int:pk>/extend", admin_api.AttemptAdminView.as_view()),
    path("uploads/sign", admin_api.UploadSignView.as_view()),
    path("audit-log", admin_api.AuditLogView.as_view()),
    path("email-health", admin_api.EmailHealthView.as_view()),
    path("email-test", admin_api.EmailTestView.as_view()),
    path("home-stats", admin_api.HomeStatsAdminView.as_view()),
] + adm.urls

api_v1 = [
    path("auth/", include("accounts.urls")),
    path("me", MeView.as_view()),
    path("contact", ContactView.as_view()),
    path("home-stats", home_stats),
    path("weekly-toppers", toppers_list),
    path("team", team_list),
    path("notifications", NotificationsView.as_view()),
    path("notifications/read-all", NotificationReadView.as_view()),
    path("notifications/<int:pk>/read", NotificationReadView.as_view()),
    path("", include("exams.urls")),
    path("admin/", include(admin_urls)),
] + public.urls

urlpatterns = [
    path("healthz", healthz),
    path("api/v1/", include(api_v1)),
    path(settings.ADMIN_URL_PATH, admin.site.urls),
]
