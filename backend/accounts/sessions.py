"""One signed-in device per student. Kept free of DRF imports so the auth class can load early."""
import hmac

SIGNED_IN_ELSEWHERE = "You were signed out because your account was signed in on another device."


def one_device(user):
    """Students get one signed-in device at a time; admins may use several."""
    return user.role != "admin"


def session_matches(user, token):
    """True when the token belongs to the user's current session (always true for admins)."""
    if not one_device(user):
        return True
    return bool(user.session_id) and hmac.compare_digest(str(token.get("sid", "")), user.session_id)
