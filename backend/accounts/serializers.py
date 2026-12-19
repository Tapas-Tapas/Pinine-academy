from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class MeSerializer(serializers.ModelSerializer):
    # Exams an admin reset for this student: each open to them even without general access.
    exam_passes = serializers.SerializerMethodField()

    def get_exam_passes(self, user):
        from django.utils import timezone

        from exams.models import RetakePass

        return list(RetakePass.objects.filter(user=user, expires_at__gt=timezone.now()).values_list("exam_id", flat=True))

    class Meta:
        model = User
        fields = [
            "id", "email", "full_name", "role", "whatsapp", "student_class", "target_exam",
            "medium", "email_verified", "date_joined", "live_access_until", "practice_access_until",
            "exam_passes",
        ]
        read_only_fields = ["id", "email", "role", "email_verified", "date_joined", "live_access_until", "practice_access_until"]


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    full_name = serializers.CharField(max_length=120)
    student_class = serializers.ChoiceField(choices=User.StudentClass.choices)
    target_exam = serializers.ChoiceField(choices=User.Target.choices)
    whatsapp = serializers.RegexField(r"^\+?[0-9 ]{10,16}$", required=False, allow_blank=True)
    consent = serializers.BooleanField()

    def validate_email(self, value):
        return value.strip().lower()

    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError("Accept the privacy policy (a parent or guardian must agree if you are under 18).")
        return value

    def validate(self, data):
        validate_password(data["password"], User(email=data["email"], full_name=data["full_name"]))
        return data


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class OTPRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()
    purpose = serializers.ChoiceField(choices=["verify", "login", "reset"])


class OTPVerifySerializer(serializers.Serializer):
    email = serializers.EmailField()
    purpose = serializers.ChoiceField(choices=["verify", "login"])
    code = serializers.RegexField(r"^\d{6}$")


class ResetConfirmSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.RegexField(r"^\d{6}$")
    new_password = serializers.CharField(min_length=8, max_length=128)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class GoogleSerializer(serializers.Serializer):
    id_token = serializers.CharField()
    # Only needed the first time, when the Google account has no Pinene account yet.
    student_class = serializers.ChoiceField(choices=User.StudentClass.choices, required=False)
    target_exam = serializers.ChoiceField(choices=User.Target.choices, required=False)
    consent = serializers.BooleanField(required=False, default=False)
