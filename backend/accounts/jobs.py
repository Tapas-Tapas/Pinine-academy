from datetime import timedelta

from django.core.management import call_command
from django.utils import timezone

from core.jobs import job

from .models import EmailOTP


@job("housekeeping", min_interval=timedelta(hours=23))
def housekeeping():
    """Daily: drop old OTP rows, expired login tokens and old read notifications."""
    from notices.models import Notification

    now = timezone.now()
    n = EmailOTP.objects.filter(created_at__lt=now - timedelta(days=1)).delete()[0]
    n += Notification.objects.filter(read_at__lt=now - timedelta(days=180)).delete()[0]
    call_command("flushexpiredtokens")
    return n
