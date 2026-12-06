from django.core.management.base import BaseCommand

from core.jobs import run_all


class Command(BaseCommand):
    help = "Run scheduled jobs. Cron calls this every minute."

    def add_arguments(self, parser):
        parser.add_argument("--only", nargs="*", help="Run only these job names")
        parser.add_argument("--force", action="store_true", help="Ignore the minimum interval")

    def handle(self, *args, only=None, force=False, **opts):
        for name, result in run_all(only=only, force=force).items():
            self.stdout.write(f"{name}: {result}")
