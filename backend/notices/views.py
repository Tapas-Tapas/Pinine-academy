from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Notice, Notification


class NoticeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notice
        fields = [
            "id", "type", "title", "summary", "body", "attachment_url", "image_url", "show_on_home", "cta_label", "cta_link",
            "pinned", "published_at", "linked_exam_id",
        ]


class NoticeViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /notices?type=result — pinned first, newest first."""

    permission_classes = [AllowAny]
    serializer_class = NoticeSerializer
    filterset_fields = ["type", "show_on_home"]
    search_fields = ["title", "summary"]

    def get_queryset(self):
        qs = services.visible_notices(self.request.user)
        if self.request.query_params.get("show_on_home") in ("true", "1", "True"):
            # The home page shows the newest poster, pinned or not.
            return qs.order_by("-published_at")
        return qs.order_by("-pinned", "-published_at")


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "link", "read_at", "created_at"]


class NotificationsView(APIView):
    """Polled every 60 seconds by the frontend (paused during an exam)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(user=request.user)
        return Response({
            "unread": qs.filter(read_at__isnull=True).count(),
            "items": NotificationSerializer(qs[:20], many=True).data,
        })


class NotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk=None):
        qs = Notification.objects.filter(user=request.user, read_at__isnull=True)
        if pk is not None:
            qs = qs.filter(pk=pk)
        updated = qs.update(read_at=timezone.now())
        return Response({"marked_read": updated})
