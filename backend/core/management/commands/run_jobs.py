import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from core.jobs import run_all


class Command(BaseCommand):
    help = "Run scheduled jobs. Cron calls this every minute; on your computer use --loop instead of cron."

    def add_arguments(self, parser):
        parser.add_argument("--only", nargs="*", help="Run only these job names")
        parser.add_argument("--force", action="store_true", help="Ignore the minimum interval")
        parser.add_argument("--loop", action="store_true", help="Keep running every --every seconds (local development)")
        parser.add_argument("--every", type=int, default=60, help="Seconds between runs with --loop (default 60)")

    def handle(self, *args, only=None, force=False, loop=False, every=60, **opts):
        if not loop:
            self._run_once(only, force, quiet=False)
            return
        every = max(every, 5)
        self.stdout.write(f"Running jobs every {every}s. Press Ctrl+C to stop.")
        try:
            while True:
                try:
                    self._run_once(only, force, quiet=True)
                except Exception as exc:  # e.g. the database restarted: report it and try again next round
                    self.stderr.write(f"run failed: {exc!r}")
                close_old_connections()
                time.sleep(every)
        except KeyboardInterrupt:
            self.stdout.write("Stopped.")

    def _run_once(self, only, force, quiet):
        for name, result in run_all(only=only, force=force).items():
            # The loop prints only problems; work done is logged as job_done by core.jobs.
            if not (quiet and result in ("ok", "skipped")):
                self.stdout.write(f"{name}: {result}")
