from decimal import Decimal
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from books.catalogue import catalogue
from books.models import Book

from .helpers import client_for, make_user

PUBLIC = Path(settings.BASE_DIR).parent / "public"


def run(*args):
    out = StringIO()
    call_command("load_books", *args, stdout=out)
    return out.getvalue()


def ranges(books, series):
    return [(b["module"], b["module_to"] or b["module"], b["class_level"] if "JEE" in series or "NEET" in series else b["subject"])
            for b in books if b["series"] == series]


class LoadBooksTests(TestCase):
    def test_sets_cover_every_module_once_and_ship_their_covers(self):
        books = catalogue()
        for b in books:
            if b["cover_url"]:
                self.assertTrue((PUBLIC / b["cover_url"].lstrip("/")).exists(), b["cover_url"])
        self.assertEqual(ranges(books, "JEE Physics"), [(1, 4, "Class 11"), (5, 8, "Class 12")])
        self.assertEqual(ranges(books, "NEET Biology"), [(1, 5, "Class 11"), (6, 10, "Class 12")])
        self.assertEqual(ranges(books, "Class 9 Foundation"), [
            (1, 2, "Physics"), (3, 4, "Chemistry"), (5, 6, "Biology"), (7, 8, "Mathematics"), (10, 11, "Social Science"),
        ])
        self.assertEqual(len({b["slug"] for b in books}), len(books))

    def test_dry_run_saves_nothing_then_load_is_repeatable(self):
        self.assertIn("Would add", run("--dry-run"))
        self.assertEqual(Book.objects.count(), 0)

        run()
        total = len(catalogue())
        self.assertEqual(Book.objects.count(), total)
        jee = Book.objects.get(slug="jee-physics-class-12-modules-5-8")
        self.assertEqual((jee.series, jee.module, jee.module_to, jee.class_level), ("JEE Physics", 5, 8, "Class 12"))
        self.assertEqual(jee.cover_url, "/books/covers/jee-physics-class-12-modules-5-8.webp")
        self.assertEqual(jee.price, Decimal("1596"))  # 4 modules at the per-module starting price

        self.assertIn(f"updated 0, unchanged {total}, hidden 0", run())

    def test_single_module_books_are_hidden_when_their_set_arrives(self):
        old = Book.objects.create(title="JEE Physics Module 5", slug="jee-physics-module-5", series="JEE Physics", module=5,
                                  category="jee", price=399, mrp=449, stock=3,
                                  cover_url="/books/covers/jee-physics-module-5.webp")
        mental = Book.objects.create(title="Class 9 Mental Ability", slug="class-9-mental-ability-module-5",
                                     series="Class 9 Foundation", module=5, category="class_9_10", price=299, mrp=349)
        self.assertIn("hidden 1 replaced", run())
        old.refresh_from_db()
        self.assertEqual((old.is_active, old.series, old.module, old.cover_url, old.stock), (False, "", None, "", 3))
        mental.refresh_from_db()  # kept, moved to its own series so Biology can have modules 5–6
        self.assertEqual((mental.is_active, mental.series, mental.module), (True, "Class 9 Mental Ability", 1))
        self.assertTrue(Book.objects.filter(series="Class 9 Foundation", module=5, module_to=6).exists())

    def test_admin_edits_survive_a_reload(self):
        run()
        b = Book.objects.get(slug="neet-biology-class-11-modules-1-5")
        b.price, b.mrp, b.stock, b.is_active = Decimal("450"), Decimal("500"), 7, False
        b.cover_url = "https://res.cloudinary.com/demo/image/upload/new.jpg"
        b.title = "Old title"
        b.save()

        run()
        b.refresh_from_db()
        self.assertEqual((b.price, b.mrp, b.stock, b.is_active), (Decimal("450"), Decimal("500"), 7, False))
        self.assertEqual(b.cover_url, "https://res.cloudinary.com/demo/image/upload/new.jpg")
        self.assertEqual(b.title, "NEET Biology for Class 11")

    def test_public_api_lists_series_and_admin_guards_cover_and_modules(self):
        run()
        r = APIClient().get("/api/v1/books?series=JEE+Chemistry&page_size=50").json()
        rows = r.get("results", r)
        self.assertEqual([(x["module"], x["module_to"]) for x in rows], [(1, 4), (5, 8)])

        admin = client_for(make_user("admin@example.com", role="admin"))
        b = Book.objects.get(slug="jee-chemistry-class-12-modules-5-8")
        r = admin.patch(f"/api/v1/admin/books/{b.id}", {"cover_url": "javascript:alert(1)"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = admin.patch(f"/api/v1/admin/books/{b.id}", {"module": 4}, format="json")  # 4–8 overlaps the Class 11 book
        self.assertEqual(r.status_code, 400)
        self.assertIn("modules 1–4", r.json()["error"]["fields"]["module"][0])
        r = admin.patch(f"/api/v1/admin/books/{b.id}", {"module_to": 3}, format="json")
        self.assertEqual(r.status_code, 400)
        r = admin.patch(f"/api/v1/admin/books/{b.id}", {"module_to": 9}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
