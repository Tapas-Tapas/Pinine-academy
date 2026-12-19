from django.urls import path

from . import views

urlpatterns = [
    path("attempts/<int:pk>/answers", views.AttemptAnswersView.as_view()),
    path("attempts/<int:pk>/heartbeat", views.AttemptHeartbeatView.as_view()),
    path("attempts/<int:pk>/violation", views.AttemptViolationView.as_view()),
    path("attempts/<int:pk>/submit", views.AttemptSubmitView.as_view()),
    path("attempts/<int:pk>/result", views.AttemptResultView.as_view()),
    path("attempts/<int:pk>/review", views.AttemptReviewView.as_view()),
    path("me/attempts", views.MyAttemptsView.as_view()),
    path("me/registrations", views.MyRegistrationsView.as_view()),
    path("exam-schedule", views.ExamScheduleView.as_view()),
]
