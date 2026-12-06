from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Every /api/v1/admin/ route uses this. A test checks that none forgets it."""

    message = "Admin access only."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == "admin")


class IsVerifiedStudent(BasePermission):
    """Exam registration and orders need a verified email."""

    message = "Verify your email first. We sent a code when you signed up."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.email_verified)
