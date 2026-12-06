import logging

from django.utils import timezone

from core.exceptions import AppError
from core.jobs import job

from . import services
from .models import Notice

log = logging.getLogger(__name__)


@job("publish_scheduled_notices")
def publish_scheduled_notices():
    n = 0
    due = Notice.objects.filter(status=Notice.Status.SCHEDULED, publish_at__lte=timezone.now()).values_list("pk", flat=True)
    for pk in list(due):
        try:
            services.publish_notice(pk)
            n += 1
        except AppError as exc:
            # e.g. results not ready yet: the notice stays scheduled and is retried next minute.
            Notice.objects.filter(pk=pk).update(last_error=str(exc.detail)[:300])
            log.warning("scheduled_notice_waiting", extra={"notice": pk, "reason": exc.code})
    return n


@job("fanout_notifications")
def fanout_notifications():
    n = 0
    for notice in Notice.objects.filter(status=Notice.Status.PUBLISHED, fanned_out_at__isnull=True):
        if notice.notify_in_app or notice.notify_email:
            n += services.fanout_notice(notice)
        else:
            Notice.objects.filter(pk=notice.pk).update(fanned_out_at=timezone.now())
    from exams.services import create_exam_reminders

    n += create_exam_reminders()
    return n


@job("send_notification_emails")
def send_notification_emails():
    return services.send_pending_emails()
