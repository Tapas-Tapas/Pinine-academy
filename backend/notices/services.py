import logging
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape, linebreaks
from django.db import transaction
from django.utils import timezone

from core.audit import audit
from core.exceptions import AppError

from .models import Notice, Notification

log = logging.getLogger(__name__)
User = get_user_model()
MAX_EMAIL_ATTEMPTS = 5
EMAIL_BATCH = 100


def notify_user(user, kind, title, body="", link="", dedupe_key="", email=False):
    """Create one notification. Running it twice with the same dedupe_key does nothing the second time."""
    Notification.objects.bulk_create(
        [Notification(user=user, kind=kind, title=title[:200], body=body[:500], link=link, dedupe_key=dedupe_key,
                      email_status="pending" if email else "skip")],
        ignore_conflicts=True,
    )


def audience_users(notice):
    qs = User.objects.filter(is_active=True, role="student")
    a = notice.audience
    if a == Notice.Audience.CLASS:
        qs = qs.filter(student_class=notice.audience_value)
    elif a == Notice.Audience.TARGET:
        qs = qs.filter(target_exam=notice.audience_value)
    elif a == Notice.Audience.REGISTRANTS:
        qs = qs.filter(exam_registrations__exam=notice.linked_exam)
    return qs


def publish_notice(notice_id, actor=None):
    """Publish now. With publish_results, results and the notice go live in one transaction,
    so a result notice can never appear before the results. Safe to call twice."""
    from exams.services import publish_results

    with transaction.atomic():
        notice = Notice.objects.select_for_update().get(pk=notice_id)
        if notice.status == Notice.Status.PUBLISHED:
            return notice
        if notice.publish_results:
            publish_results(notice.linked_exam_id, actor)  # raises if the exam is not ready
        notice.status = Notice.Status.PUBLISHED
        notice.published_at = timezone.now()
        notice.last_error = ""
        notice.save(update_fields=["status", "published_at", "last_error", "updated_at"])
        if actor is not None:
            audit(actor, "notice.publish", notice, after={"title": notice.title})
    return notice


def fanout_notice(notice):
    """Create in-app notifications for the audience. Dedupe keys make re-runs harmless."""
    if notice.audience == Notice.Audience.PUBLIC:
        users = User.objects.filter(is_active=True, role="student")
    else:
        users = audience_users(notice)
    link = notice.cta_link or f"/notices/{notice.pk}"
    batch, count = [], 0
    for uid in users.values_list("id", flat=True).iterator(chunk_size=500):
        batch.append(Notification(
            user_id=uid, kind="notice", title=notice.title, body=notice.summary, link=link,
            dedupe_key=f"notice:{notice.pk}", email_status="pending" if notice.notify_email else "skip",
        ))
        if len(batch) >= 500:
            count += len(Notification.objects.bulk_create(batch, ignore_conflicts=True))
            batch = []
    if batch:
        count += len(Notification.objects.bulk_create(batch, ignore_conflicts=True))
    if not Notice.objects.filter(pk=notice.pk).update(fanned_out_at=timezone.now()):
        # The notice was deleted while this ran: drop what was just created.
        delete_notice_notifications(notice.pk)
        return 0
    return count


def delete_notice_notifications(notice_id):
    """Remove a notice's in-app notifications and its unsent emails (sent ones cannot be recalled)."""
    return Notification.objects.filter(kind="notice", dedupe_key=f"notice:{notice_id}").delete()[0]


def site_link(link):
    """A full https:// address for a notification's link, so it works from an email."""
    base = settings.SITE_URL.rstrip("/")
    if not link:
        return base
    if link.startswith(("http://", "https://")):
        return link
    return base + (link if link.startswith("/") else "/" + link)


def notification_email(n):
    """The email for one notification: plain text plus a simple branded HTML version."""
    url = site_link(n.link)
    button = "Read the notice" if n.kind == "notice" else "Open Pinene Academy"
    text = "\n\n".join(p for p in [n.body, f"{button}: {url}", "Pinene Academy"] if p)
    body_html = linebreaks(escape(n.body)) if n.body else ""
    html = f"""<!doctype html>
<html><body style="margin:0;background:#F4F6F5;font-family:Arial,Helvetica,sans-serif;color:#161A47">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#161A47;padding:18px 28px;color:#ffffff;font-size:17px;font-weight:bold">Pinene Academy</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#161A47">{escape(n.title)}</h1>
<div style="font-size:15px;line-height:1.6;color:#3B4060">{body_html}</div>
<p style="margin:24px 0 0"><a href="{escape(url)}" style="display:inline-block;background:#017A45;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">{button}</a></p>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #E3E6EA;font-size:12px;line-height:1.5;color:#6B7085">
You get this email because you have a Pinene Academy account.
</td></tr>
</table></td></tr></table></body></html>"""
    msg = EmailMultiAlternatives(n.title, text, None, [n.user.email])
    msg.attach_alternative(html, "text/html")
    return msg


DAILY_LIMIT_WAIT = timedelta(hours=3)


def is_daily_limit(exc):
    """Gmail answers 550 5.4.5 "Daily user sending limit exceeded" once its cap is used up."""
    text = str(exc).lower()
    return "5.4.5" in text or "sending limit" in text


def send_pending_emails():
    """Send queued notification emails in batches; back off and give up after 5 tries."""
    now = timezone.now()
    sent = 0
    with transaction.atomic():
        rows = list(
            Notification.objects.select_for_update(skip_locked=True)
            .filter(email_status="pending")
            .exclude(email_next_try_at__gt=now)
            .select_related("user")[:EMAIL_BATCH]
        )
        for n in rows:
            try:
                notification_email(n).send(fail_silently=False)
                n.email_status = "sent"
                sent += 1
            except Exception as exc:
                if is_daily_limit(exc):
                    # Gmail's daily cap: not this email's fault. Keep it, and the rest, for later.
                    n.email_next_try_at = now + DAILY_LIMIT_WAIT
                    n.save(update_fields=["email_next_try_at"])
                    log.warning("email_daily_limit_reached", extra={"sent_this_run": sent})
                    break
                n.email_attempts += 1
                if n.email_attempts >= MAX_EMAIL_ATTEMPTS:
                    n.email_status = "failed"
                    log.warning("notification_email_failed", extra={"notification": n.pk})
                else:
                    n.email_next_try_at = now + timedelta(minutes=2 ** n.email_attempts)
            n.save(update_fields=["email_status", "email_attempts", "email_next_try_at"])
    return sent


def visible_notices(user):
    qs = Notice.objects.filter(status=Notice.Status.PUBLISHED)
    if not user or not user.is_authenticated:
        return qs.filter(audience=Notice.Audience.PUBLIC)
    if user.role == "admin":
        return qs
    from django.db.models import Q

    return qs.filter(
        Q(audience__in=[Notice.Audience.PUBLIC, Notice.Audience.STUDENTS])
        | Q(audience=Notice.Audience.CLASS, audience_value=user.student_class)
        | Q(audience=Notice.Audience.TARGET, audience_value=user.target_exam)
        | Q(audience=Notice.Audience.REGISTRANTS, linked_exam__registrations__user=user)
    ).distinct()


def require_publishable(notice):
    if notice.status == Notice.Status.PUBLISHED:
        raise AppError("already_published", "This notice is already published.", 409)
