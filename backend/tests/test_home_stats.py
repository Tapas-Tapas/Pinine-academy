from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from core.home_stats import rounded
from core.models import AuditLog, HomeStat

from .helpers import client_for, make_book, make_user


class RoundingTests(TestCase):
    def test_rounds_down_and_adds_plus(self):
        cases = {0: "0", 87: "87", 100: "100+", 109: "100+", 1237: "1,200+", 9999: "9,900+",
                 23950: "23,000+", 99999: "99,000+", 100000: "1 lakh+", 125000: "1.2 lakh+", 1999999: "19.9 lakh+"}
        for n, want in cases.items():
            self.assertEqual(rounded(n), want, n)


class HomeStatsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        self.anon = APIClient()

    def public(self):
        cache.clear()
        return {i["key"]: i for i in self.anon.get("/api/v1/home-stats").json()["items"]}

    def save(self, **changes):
        items = self.admin.get("/api/v1/admin/home-stats").json()["items"]
        rows = []
        for i in items:
            row = {k: i[k] for k in ("key", "mode", "custom_value", "label", "show_from")}
            row.update(changes.get(i["key"], {}))
            rows.append(row)
        return self.admin.put("/api/v1/admin/home-stats", {"items": rows}, format="json")

    def test_seeded_and_small_counts_stay_hidden(self):
        self.assertEqual(HomeStat.objects.count(), 4)
        for n in range(3):
            make_book(title=f"Book {n}")
        self.assertNotIn("books", self.public())  # 3 is below the default of 5

    def test_count_shows_once_it_passes_the_minimum(self):
        for n in range(6):
            make_book(title=f"Book {n}")
        self.assertEqual(self.public()["books"]["value"], "6")

    def test_only_verified_active_students_count(self):
        self.save(students={"show_from": 1})
        make_user("a@example.com")
        make_user("b@example.com", verified=False)
        make_user("c@example.com", is_active=False)
        make_user("d@example.com", role="admin")
        self.assertEqual(self.public()["students"]["value"], "1")

    def test_custom_value_and_hidden(self):
        r = self.save(papers={"mode": "custom", "custom_value": "2015–2026"}, books={"mode": "hidden"})
        self.assertEqual(r.status_code, 200, r.content)
        pub = self.public()
        self.assertEqual(pub["papers"]["value"], "2015–2026")
        self.assertNotIn("books", pub)
        self.assertTrue(AuditLog.objects.filter(action="home_stat.update").exists())

    def test_saving_clears_the_cache(self):
        self.anon.get("/api/v1/home-stats")  # warm the cache
        self.save(papers={"mode": "custom", "custom_value": "500+"})
        items = self.anon.get("/api/v1/home-stats").json()["items"]
        self.assertIn("500+", [i["value"] for i in items])

    def test_custom_needs_a_value(self):
        r = self.save(students={"mode": "custom", "custom_value": "  "})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(HomeStat.objects.get(key="students").mode, "auto")

    def test_label_required_and_length_limited(self):
        self.assertEqual(self.save(books={"label": ""}).status_code, 400)
        self.assertEqual(self.save(books={"label": "x" * 41}).status_code, 400)

    def test_students_cannot_edit(self):
        r = client_for(make_user()).put("/api/v1/admin/home-stats", {"items": []}, format="json")
        self.assertEqual(r.status_code, 403)
