from datetime import datetime, timedelta, timezone

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from core import cloudinary


class Command(BaseCommand):
    help = ("Delete uploaded files no record uses any more (abandoned or replaced uploads). "
            "Only files in CLOUDINARY_FOLDER older than --min-age-hours are considered. Without --delete "
            "(or CLOUDINARY_CLEANUP_DELETE=true) it only lists what it would delete.")

    def add_arguments(self, parser):
        parser.add_argument("--delete", action="store_true", help="Delete the files instead of only listing them")
        parser.add_argument("--min-age-hours", type=int, default=24,
                            help="Leave files younger than this alone; an admin may still be filling in the form (default 24)")
        parser.add_argument("--force", action="store_true",
                            help="Allow deleting more than half of all files (normally a sign something is wrong)")

    def handle(self, *args, delete=False, min_age_hours=24, force=False, **opts):
        if not cloudinary.config():
            raise CommandError("CLOUDINARY_URL is not set.")
        delete = delete or settings.CLOUDINARY_CLEANUP_DELETE
        cutoff = datetime.now(timezone.utc) - timedelta(hours=max(min_age_hours, 1))

        # Read everything first, so a failure part-way deletes nothing.
        used = cloudinary.in_use()
        files = {rtype: cloudinary.list_files(rtype) for rtype in cloudinary.RESOURCE_TYPES}
        total = sum(len(v) for v in files.values())
        unused = {
            rtype: [f["public_id"] for f in found if (rtype, f["public_id"]) not in used
                    and datetime.fromisoformat(f["created_at"].replace("Z", "+00:00")) < cutoff]
            for rtype, found in files.items()
        }
        count = sum(len(v) for v in unused.values())

        for rtype, ids in unused.items():
            for public_id in ids:
                self.stdout.write(f"{'delete' if delete else 'would delete'}: {rtype} {public_id}")
        self.stdout.write(f"{total} files on Cloudinary, {count} not used by the site.")
        if not delete:
            if count:
                self.stdout.write("Nothing deleted (dry run). Set CLOUDINARY_CLEANUP_DELETE=true or pass --delete.")
            return
        if count > 10 and count * 2 > total and not force:
            raise CommandError(f"Refusing to delete {count} of {total} files. Check the list above, "
                               "then run again with --force if it is right.")
        done = sum(cloudinary.delete_files(rtype, ids) for rtype, ids in unused.items() if ids)
        self.stdout.write(f"Deleted {done} files.")
