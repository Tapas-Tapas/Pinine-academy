"""Cloudinary files: old photos are removed when replaced or deleted, and the nightly cleanup
removes only old files that nothing on the site uses."""
from datetime import datetime, timedelta, timezone
from io import StringIO
from unittest import mock

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from core import cloudinary
from notices.models import Notice

from .helpers import client_for, make_book, make_exam, make_user

API = "/api/v1/admin"
CLOUD = "cloudinary://key:secret@demo"


def url(public_id, rtype="image", ext=".jpg"):
    return f"https://res.cloudinary.com/demo/{rtype}/upload/v1712345678/{public_id}{ext}"


@override_settings(CLOUDINARY_URL=CLOUD)
class RefTests(TestCase):
    def test_reads_our_uploads_from_their_links(self):
        self.assertEqual(cloudinary.ref_from_url(url("pinene/covers/bio-k3f9a2")), ("image", "pinene/covers/bio-k3f9a2"))
        self.assertEqual(cloudinary.ref_from_url("https://res.cloudinary.com/demo/image/upload/pinene/team/a1.png"),
                         ("image", "pinene/team/a1"))
        # Raw files (e.g. a .docx attachment) keep their extension in the id.
        self.assertEqual(cloudinary.ref_from_url(url("pinene/notices/form.docx", "raw", "")), ("raw", "pinene/notices/form.docx"))

    def test_ignores_everything_else(self):
        for other in ["https://res.cloudinary.com/othercloud/image/upload/v1/pinene/covers/x.jpg",  # another account
                      url("someone-elses/photo"),  # outside our folders
                      "https://example.com/pinene/covers/x.jpg", "/books/covers/bio.webp", "", None]:
            self.assertIsNone(cloudinary.ref_from_url(other), other)

    @override_settings(CLOUDINARY_FOLDER="pinene-dev")
    def test_another_folder_never_touches_the_live_sites_files(self):
        self.assertIsNone(cloudinary.ref_from_url(url("pinene/covers/live-cover")))
        self.assertEqual(cloudinary.ref_from_url(url("pinene-dev/covers/c")), ("image", "pinene-dev/covers/c"))
        self.assertEqual(cloudinary.folder("covers"), "pinene-dev/covers")
        with mock.patch("core.cloudinary.destroy") as destroy, self.captureOnCommitCallbacks(execute=True):
            cloudinary.release({("image", "pinene/covers/live-cover")})
        destroy.assert_not_called()

    def test_finds_links_inside_text(self):
        text = f"See the chart ![chart]({url('pinene/notices/chart')}). And {url('pinene/notices/form.pdf', ext='')}."
        self.assertEqual(cloudinary.refs_in_text(text), {("image", "pinene/notices/chart"), ("image", "pinene/notices/form")})


@override_settings(CLOUDINARY_URL=CLOUD)
class ReleaseTests(TestCase):
    def setUp(self):
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        patcher = mock.patch("core.cloudinary.destroy")
        self.destroy = patcher.start()
        self.addCleanup(patcher.stop)

    def removed(self):
        return {c.args[0] for c in self.destroy.call_args_list}

    def test_replacing_a_book_cover_removes_the_old_one(self):
        book = make_book()
        book.cover_public_id, book.cover_url = "pinene/covers/old", url("pinene/covers/old")
        book.save()
        with self.captureOnCommitCallbacks(execute=True):
            r = self.admin.patch(f"{API}/books/{book.pk}", {"cover_public_id": "pinene/covers/new",
                                                            "cover_url": url("pinene/covers/new")}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.removed(), {("image", "pinene/covers/old")})

    def test_a_file_another_record_still_uses_is_kept(self):
        shared = url("pinene/covers/shared")
        a, b = make_book("Book A"), make_book("Book B")
        for book in (a, b):
            book.cover_url = shared
            book.save()
        with self.captureOnCommitCallbacks(execute=True):
            self.admin.patch(f"{API}/books/{a.pk}", {"cover_url": ""}, format="json")
        self.destroy.assert_not_called()

    def test_hiding_a_book_keeps_its_cover(self):
        book = make_book()
        book.cover_public_id, book.cover_url = "pinene/covers/c", url("pinene/covers/c")
        book.save()
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin.delete(f"{API}/books/{book.pk}").status_code, 204)
        self.destroy.assert_not_called()  # it is hidden, not deleted, and past orders still show it

    def test_deleting_a_notice_removes_its_poster_and_attachment(self):
        n = Notice.objects.create(title="Mock test", summary="s", body="b", image_url=url("pinene/notices/poster"),
                                  attachment_url=url("pinene/notices/form.docx", "raw", ""))
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin.delete(f"{API}/notices/{n.pk}").status_code, 204)
        self.assertEqual(self.removed(), {("image", "pinene/notices/poster"), ("raw", "pinene/notices/form.docx")})

    def test_replacing_a_poster_used_in_another_notice_keeps_it(self):
        poster = url("pinene/notices/poster")
        n = Notice.objects.create(title="A", summary="s", body="b", image_url=poster)
        Notice.objects.create(title="B", summary="s", body=f"Last week's poster: {poster}")
        with self.captureOnCommitCallbacks(execute=True):
            self.admin.patch(f"{API}/notices/{n.pk}", {"image_url": url("pinene/notices/new")}, format="json")
        self.destroy.assert_not_called()

    def test_deleting_a_question_or_draft_exam_removes_its_images(self):
        exam = make_exam(n_questions=2, status="draft")
        q1, q2 = exam.questions.order_by("number")
        q1.image_url = url("pinene/questions/q1")
        q1.save()
        q2.key.solution = f"Worked answer: ![graph]({url('pinene/questions/q2-graph')})"
        q2.key.save()
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin.delete(f"{API}/questions/{q1.pk}").status_code, 204)
        self.assertEqual(self.removed(), {("image", "pinene/questions/q1")})
        self.destroy.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin.delete(f"{API}/exams/{exam.pk}").status_code, 204)
        self.assertEqual(self.removed(), {("image", "pinene/questions/q2-graph")})

    def test_nothing_is_removed_if_the_change_fails(self):
        book = make_book()
        book.cover_public_id, book.cover_url = "pinene/covers/old", url("pinene/covers/old")
        book.save()
        with self.captureOnCommitCallbacks(execute=True):
            r = self.admin.patch(f"{API}/books/{book.pk}", {"cover_url": "ftp://bad", "cover_public_id": ""}, format="json")
        self.assertEqual(r.status_code, 400)
        self.destroy.assert_not_called()

    @override_settings(CLOUDINARY_URL="")
    def test_without_cloudinary_nothing_is_attempted(self):
        n = Notice.objects.create(title="A", summary="s", body="b", image_url=url("pinene/notices/poster"))
        with self.captureOnCommitCallbacks(execute=True):
            self.admin.delete(f"{API}/notices/{n.pk}")
        self.destroy.assert_not_called()


@override_settings(CLOUDINARY_URL=CLOUD, CLOUDINARY_CLEANUP_DELETE=False)
class CleanupCommandTests(TestCase):
    def setUp(self):
        old = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat().replace("+00:00", "Z")
        new = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat().replace("+00:00", "Z")
        book = make_book()
        book.cover_public_id, book.cover_url = "pinene/covers/in-use", url("pinene/covers/in-use")
        book.save()
        self.files = {
            "image": [{"public_id": "pinene/covers/in-use", "created_at": old},
                      {"public_id": "pinene/covers/abandoned", "created_at": old},
                      {"public_id": "pinene/team/still-editing", "created_at": new}],
            "raw": [], "video": [],
        }
        lister = mock.patch("core.cloudinary.list_files", side_effect=lambda rtype: self.files[rtype])
        deleter = mock.patch("core.cloudinary.delete_files", side_effect=lambda rtype, ids: len(ids))
        lister.start(), self.addCleanup(lister.stop)
        self.delete_files = deleter.start()
        self.addCleanup(deleter.stop)

    def run_cmd(self, *args):
        out = StringIO()
        call_command("clean_cloudinary", *args, stdout=out)
        return out.getvalue()

    def test_dry_run_lists_but_deletes_nothing(self):
        out = self.run_cmd()
        self.assertIn("would delete: image pinene/covers/abandoned", out)
        self.assertNotIn("in-use", out)
        self.assertNotIn("still-editing", out)  # younger than 24 hours
        self.delete_files.assert_not_called()

    def test_deletes_only_old_unused_files(self):
        out = self.run_cmd("--delete")
        self.delete_files.assert_called_once_with("image", ["pinene/covers/abandoned"])
        self.assertIn("Deleted 1 files.", out)

    @override_settings(CLOUDINARY_CLEANUP_DELETE=True)
    def test_the_setting_turns_on_deleting(self):
        self.run_cmd()
        self.delete_files.assert_called_once()

    def test_refuses_to_delete_most_files_without_force(self):
        old = self.files["image"][1]["created_at"]
        self.files["image"] += [{"public_id": f"pinene/covers/x{i}", "created_at": old} for i in range(20)]
        with self.assertRaises(CommandError):
            self.run_cmd("--delete")
        self.delete_files.assert_not_called()
        self.run_cmd("--delete", "--force")
        self.assertEqual(len(self.delete_files.call_args.args[1]), 21)

    def test_a_failed_listing_deletes_nothing(self):
        with mock.patch("core.cloudinary.list_files", side_effect=OSError("Cloudinary is down")):
            with self.assertRaises(OSError):
                self.run_cmd("--delete")
        self.delete_files.assert_not_called()

    @override_settings(CLOUDINARY_URL="")
    def test_needs_cloudinary(self):
        with self.assertRaises(CommandError):
            self.run_cmd()
