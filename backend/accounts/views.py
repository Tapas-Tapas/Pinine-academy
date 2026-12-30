from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from core.exceptions import AppError

from . import services
from .models import User
from .serializers import (
    GoogleSerializer, LoginSerializer, MeSerializer, OTPRequestSerializer, OTPVerifySerializer,
    RegisterSerializer, ResetConfirmSerializer,
)


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "register"

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    email=d["email"], password=d["password"], full_name=d["full_name"],
                    student_class=d["student_class"], target_exam=d["target_exam"],
                    whatsapp=d.get("whatsapp", ""), parental_consent_at=timezone.now(),
                )
        except IntegrityError:
            raise AppError("email_taken", "An account with this email already exists. Sign in instead.", 409)
        next_step = "verify_email"
        try:
            services.issue_otp(user.email, "verify")
        except AppError:
            next_step = "resend_code"  # account exists; the student taps "Send a new code"
        # Not signed in yet: the account can be used only after the emailed code is entered
        # (POST auth/otp/verify with purpose "verify", which then signs the student in).
        return Response({"email": user.email, "next": next_step}, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
        ser = LoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = services.authenticate_password(ser.validated_data["email"], ser.validated_data["password"])
        if not user.email_verified:
            # Right password, unverified email: no session. Send a fresh code so the next step
            # is simply "enter the code". Only reachable with the right password, so it
            # reveals nothing about which emails have accounts.
            try:
                services.issue_otp(user.email, "verify")
            except AppError:
                pass  # a code was sent moments ago; the student can use that one
            raise AppError(
                "email_not_verified",
                f"Verify your email first. We sent a 6-digit code to {user.email}.",
                403,
                {"email": user.email},
            )
        return services.issue_tokens(Response({"user": MeSerializer(user).data}), user)


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
        ser = GoogleSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = dict(ser.validated_data)
        user = services.google_user(data.pop("id_token"), data)
        return services.issue_tokens(Response({"user": MeSerializer(user).data}), user)


class OTPRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "otp"

    def post(self, request):
        ser = OTPRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email, purpose = ser.validated_data["email"].lower(), ser.validated_data["purpose"]
        user = User.objects.filter(email=email, is_active=True).first()
        should_send = user is not None and not (purpose == "verify" and user.email_verified)
        if should_send:
            try:
                services.issue_otp(email, purpose)
            except AppError as e:
                if e.code != "otp_limit":
                    raise
                # Over the limit: say nothing different, or the reply would show the account exists.
        # Same reply either way, so this can't be used to find out who has an account.
        return Response({"status": "sent_if_account_exists"})


class OTPVerifyView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
        ser = OTPVerifySerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email, purpose = ser.validated_data["email"].lower(), ser.validated_data["purpose"]
        services.check_otp(email, purpose, ser.validated_data["code"])
        user = User.objects.filter(email=email).first()
        if not user or not user.is_active:
            raise AppError("otp_invalid", "This code has expired. Ask for a new one.")
        if not user.email_verified:
            user.email_verified = True
            user.save(update_fields=["email_verified"])
        return services.issue_tokens(Response({"user": MeSerializer(user).data}), user)


class ResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def post(self, request):
        ser = ResetConfirmSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data["email"].lower()
        services.check_otp(email, "reset", ser.validated_data["code"])
        user = User.objects.filter(email=email, is_active=True).first()
        if not user:
            raise AppError("otp_invalid", "This code has expired. Ask for a new one.")
        with transaction.atomic():
            user.set_password(ser.validated_data["new_password"])
            user.email_verified = True  # they proved they own the inbox
            user.save(update_fields=["password", "email_verified"])
            services.end_all_sessions(user)  # a stolen session must not survive a reset
        return Response({"status": "password_changed"})


class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw:
            # A visitor who never signed in: nothing to refresh, and not an error
            # (a 401 here showed as a console error on every page for every visitor).
            return Response({"access": None})
        try:
            old = RefreshToken(raw)
            # Unverified accounts get no session (covers anyone signed in before this rule).
            user = User.objects.get(pk=old["user_id"], is_active=True, email_verified=True)
            old.blacklist()  # rotation: each refresh token works once
        except (TokenError, User.DoesNotExist):
            resp = Response({"error": {"code": "not_signed_in", "message": "Please sign in again."}}, status=401)
            services.clear_refresh_cookie(resp)
            return resp
        if not services.session_matches(user, old):
            resp = Response({"error": {"code": "signed_in_elsewhere", "message": services.SIGNED_IN_ELSEWHERE}}, status=401)
            services.clear_refresh_cookie(resp)
            return resp
        return services.issue_tokens(Response({}), user, new_session=False)


class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw:
            try:
                token = RefreshToken(raw)
                token.blacklist()
                # End the session itself, so this device's access token stops working now too.
                user = User.objects.filter(pk=token["user_id"]).first()
                if user and services.one_device(user) and services.session_matches(user, token):
                    User.objects.filter(pk=user.pk).update(session_id="")
            except TokenError:
                pass
        resp = Response({"status": "signed_out"})
        services.clear_refresh_cookie(resp)
        return resp


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user).data)

    def patch(self, request):
        ser = MeSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)
