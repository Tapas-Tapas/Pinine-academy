from django.urls import path

from . import views

urlpatterns = [
    path("register", views.RegisterView.as_view()),
    path("login", views.LoginView.as_view()),
    path("google", views.GoogleLoginView.as_view()),
    path("otp/request", views.OTPRequestView.as_view()),
    path("otp/verify", views.OTPVerifyView.as_view()),
    path("password/reset-confirm", views.ResetConfirmView.as_view()),
    path("refresh", views.RefreshView.as_view()),
    path("logout", views.LogoutView.as_view()),
]
