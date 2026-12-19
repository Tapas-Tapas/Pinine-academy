"""JWT sign-in that also enforces one signed-in device per student."""
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication

from .sessions import SIGNED_IN_ELSEWHERE, session_matches


class SignedInElsewhere(exceptions.AuthenticationFailed):
    default_code = "signed_in_elsewhere"
    default_detail = SIGNED_IN_ELSEWHERE


class SingleDeviceJWTAuthentication(JWTAuthentication):
    """The user is loaded from the database on every request, so a newer sign-in on another
    device (which changes user.session_id) refuses this device's token straight away."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not session_matches(user, validated_token):
            raise SignedInElsewhere()
        return user
