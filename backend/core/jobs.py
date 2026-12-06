"""Tiny scheduler for cron.

Cron runs `python manage.py run_jobs` every minute. Each registered job:
  * takes a PostgreSQL advisory lock, so two runs never overlap;
  * records start, success, error and duration in JobRun;
  * must be safe to run twice (every job here is written that way).
"""
import logging
import time
import zlib
from dataclasses import dataclass
from datetime import timedelta

from django.db import connection
from django.utils import timezone

from .models import JobRun

log = logging.getLogger("jobs")
REGISTRY = {}


@dataclass
class Job:
    name: str
    func: callable
    min_interval: timedelta


def job(name, min_interval=timedelta(minutes=1)):
    def wrap(func):
        REGISTRY[name] = Job(name, func, min_interval)
        return func

    return wrap


def _lock_key(name):
    return zlib.crc32(f"pinene-job:{name}".encode())


def run_job(j, force=False):
    run, _ = JobRun.objects.get_or_create(name=j.name)
    now = timezone.now()
    if not force and run.last_success_at and now - run.last_success_at < j.min_interval - timedelta(seconds=5):
        return "skipped"
    with connection.cursor() as cur:
        cur.execute("SELECT pg_try_advisory_lock(%s)", [_lock_key(j.name)])
        if not cur.fetchone()[0]:
            log.info("job_locked", extra={"job": j.name})
            return "locked"
    try:
        run.last_started_at = now
        run.save(update_fields=["last_started_at"])
        t0 = time.monotonic()
        try:
            processed = j.func() or 0
        except Exception as exc:  # recorded, then the next job still runs
            log.exception("job_failed", extra={"job": j.name})
            run.last_error = f"{timezone.now().isoformat()} {exc!r}"[:2000]
            run.save(update_fields=["last_error"])
            return "failed"
        run.last_success_at = timezone.now()
        run.last_duration_ms = int((time.monotonic() - t0) * 1000)
        run.last_processed = processed
        run.last_error = ""
        run.save(update_fields=["last_success_at", "last_duration_ms", "last_processed", "last_error"])
        if processed:
            log.info("job_done", extra={"job": j.name, "processed": processed, "ms": run.last_duration_ms})
        return "ok"
    finally:
        with connection.cursor() as cur:
            cur.execute("SELECT pg_advisory_unlock(%s)", [_lock_key(j.name)])


def run_all(only=None, force=False):
    # Import job modules so their @job decorators register.
    import exams.jobs  # noqa: F401
    import notices.jobs  # noqa: F401
    import accounts.jobs  # noqa: F401

    results = {}
    for name, j in REGISTRY.items():
        if only and name not in only:
            continue
        results[name] = run_job(j, force=force)
    return results
