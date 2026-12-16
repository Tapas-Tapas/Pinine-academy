from datetime import timedelta

from django.db import connection
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ContactMessage, JobRun

STALE_AFTER = timedelta(minutes=3)


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def healthz(request):
    """Basic: database reachable. ?deep=1 also fails if any every-minute job is stale."""
    try:
        with connection.cursor() as cur:
            cur.execute("SELECT 1")
    except Exception:
        return Response({"status": "down", "database": "unreachable"}, status=503)

    body = {"status": "ok", "database": "ok", "time": timezone.now().isoformat()}
    if request.query_params.get("deep"):
        now = timezone.now()
        stale = [
            r.name
            for r in JobRun.objects.exclude(name="housekeeping")
            if not r.last_success_at or now - r.last_success_at > STALE_AFTER
        ]
        body["stale_jobs"] = stale
        if stale:
            body["status"] = "degraded"
            return Response(body, status=503)
    return Response(body)


class ContactSerializer(serializers.ModelSerializer):
    website = serializers.CharField(required=False, allow_blank=True, write_only=True)  # hidden spam trap

    class Meta:
        model = ContactMessage
        fields = ["name", "phone", "email", "topic", "sender_role", "order_number", "message", "website"]

    def validate(self, data):
        if not data.get("phone") and not data.get("email"):
            raise serializers.ValidationError({"phone": "Give a phone number or an email so we can reply."})
        return data


class ContactView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "contact"

    def post(self, request):
        ser = ContactSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        if ser.validated_data.pop("website", ""):
            # Bots fill the hidden field: pretend success, store nothing.
            return Response({"status": "received"}, status=status.HTTP_201_CREATED)
        ser.save()
        return Response({"status": "received"}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([AllowAny])
def home_stats(request):
    from .home_stats import public_stats

    return Response({"items": public_stats()})


@api_view(["GET"])
@permission_classes([AllowAny])
def toppers_list(request):
    from .toppers import public_toppers

    return Response(public_toppers())


@api_view(["GET"])
@permission_classes([AllowAny])
def team_list(request):
    from .team import public_team

    return Response(public_team())
