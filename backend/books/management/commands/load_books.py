"""Add or update every Pinene Academy book from books/catalogue.py.

    python manage.py load_books --dry-run   # show what would change
    python manage.py load_books             # apply

Safe to run again: books are matched by slug. For a book that already exists it updates the title,
series, modules and other descriptions, and fills in the cover only if the book has none. It never
changes price, MRP, stock, featured or hidden status, so edits made in Admin → Books are kept.

Books listed in catalogue.retired() (replaced by a set) are hidden and taken out of their series.
They are not deleted, so past orders still show them.
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from books.catalogue import catalogue, retired
from books.models import Book

DESCRIPTIVE = ["title", "series", "module", "module_to", "category", "class_level", "subject", "useful_for",
               "subtitle", "description", "author", "cover_color"]


class Command(BaseCommand):
    help = "Add or update every Pinene Academy book (Class 9–12, JEE and NEET sets)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Show what would change without saving")
        parser.add_argument("--stock", type=int, default=100, help="Stock for newly added books (default 100)")

    def handle(self, *args, dry_run=False, stock=100, **opts):
        created = updated = unchanged = hidden = 0
        rows = catalogue()
        with transaction.atomic():
            # 1. Retire replaced books first, so their series and module numbers are free.
            for book in Book.objects.filter(slug__in=retired()).exclude(is_active=False, series="", module=None):
                hidden += 1
                self.stdout.write(f"  - {book.title} (replaced by a set)")
                book.is_active, book.series, book.module, book.module_to = False, "", None, None
                if book.cover_url == f"/books/covers/{book.slug}.webp":
                    book.cover_url = ""  # the site no longer ships that file
                book.save(update_fields=["is_active", "series", "module", "module_to", "cover_url", "updated_at"])

            # 2. Update books that exist, before adding new ones that may take their old module numbers.
            existing = {b.slug: b for b in Book.objects.filter(slug__in=[r["slug"] for r in rows])}
            for row in rows:
                book = existing.get(row["slug"])
                if book is None:
                    continue
                changes = {k: row[k] for k in DESCRIPTIVE if getattr(book, k) != row[k]}
                if not book.cover_url and row["cover_url"]:
                    changes["cover_url"] = row["cover_url"]
                if not changes:
                    unchanged += 1
                    continue
                updated += 1
                self.stdout.write(f"  ~ {row['title']}: {', '.join(sorted(changes))}")
                for k, v in changes.items():
                    setattr(book, k, v)
                book.save(update_fields=[*changes, "updated_at"])

            # 3. Add the new ones.
            for row in rows:
                if row["slug"] in existing:
                    continue
                created += 1
                self.stdout.write(f"  + {row['title']}")
                Book.objects.create(
                    **{k: row[k] for k in DESCRIPTIVE}, slug=row["slug"], cover_url=row["cover_url"],
                    price=Decimal(row["price"]), mrp=Decimal(row["mrp"]), stock=stock,
                )
            if dry_run:
                transaction.set_rollback(True)
        verb = "Would add" if dry_run else "Added"
        self.stdout.write(self.style.SUCCESS(
            f"{verb} {created}, updated {updated}, unchanged {unchanged}, hidden {hidden} replaced books."
        ))
