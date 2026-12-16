"""Admin posts order updates and courier details; the student sees them on their order."""
from django.test import TestCase

from core.models import AuditLog
from notices.models import Notification
from orders.models import Order

from .helpers import client_for, make_book, make_user
from .test_accounts_orders import DETAILS

API = "/api/v1/admin"


class OrderTrackingTests(TestCase):
    def setUp(self):
        self.admin = client_for(make_user("admin@example.com", role="admin"))
        self.student_user = make_user("s@example.com")
        self.student = client_for(self.student_user)
        book = make_book(stock=5)
        num = self.student.post("/api/v1/orders", {"idempotency_key": "key-00000001",
                                                   "items": [{"book_id": book.pk, "quantity": 1}], **DETAILS},
                                format="json").data["order_number"]
        self.order = Order.objects.get(order_number=num)

    def update(self, client=None, **body):
        return (client or self.admin).post(f"{API}/orders/{self.order.pk}/update", body, format="json")

    def student_view(self):
        return self.student.get(f"/api/v1/orders/{self.order.order_number}").data

    def test_note_reaches_student_without_changing_status(self):
        r = self.update(note="Book 3 is reprinting, ships Monday.")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["status"], "pending")
        last = self.student_view()["events"][-1]
        self.assertEqual((last["from_status"], last["to_status"], last["note"]),
                         ("pending", "pending", "Book 3 is reprinting, ships Monday."))
        n = Notification.objects.get(user=self.student_user, kind="order")
        self.assertEqual(n.link, f"/dashboard/orders/{self.order.order_number}")
        self.assertEqual(n.email_status, "skip")
        self.assertTrue(AuditLog.objects.filter(action="order.update").exists())

    def test_courier_details_are_shown_and_first_save_is_emailed(self):
        r = self.update(courier="India Post", tracking_number="EE123456789IN", tracking_url="https://www.indiapost.gov.in/")
        self.assertEqual(r.status_code, 200, r.data)
        o = self.student_view()
        self.assertEqual((o["courier"], o["tracking_number"]), ("India Post", "EE123456789IN"))
        self.assertIn("EE123456789IN", o["events"][-1]["note"])
        self.assertEqual(Notification.objects.get(user=self.student_user).email_status, "pending")

        # Correcting the number later notifies again, but only in the app.
        self.assertEqual(self.update(tracking_number="EE987654321IN").status_code, 200)
        self.assertEqual(list(Notification.objects.order_by("id").values_list("email_status", flat=True)), ["pending", "skip"])

    def test_empty_or_unchanged_update_is_refused(self):
        self.assertEqual(self.update(note="  ").status_code, 400)
        self.update(courier="DTDC")
        self.assertEqual(self.update(courier="DTDC").status_code, 400)

    def test_tracking_link_must_be_web_address(self):
        r = self.update(tracking_url="javascript:alert(1)")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Order.objects.get(pk=self.order.pk).tracking_url, "")

    def test_cancelled_order_takes_no_updates(self):
        self.admin.post(f"{API}/orders/{self.order.pk}/transition", {"to_status": "cancelled"}, format="json")
        self.assertEqual(self.update(note="hello").status_code, 409)

    def test_students_cannot_post_updates(self):
        self.assertEqual(self.update(self.student, note="hi").status_code, 403)

    def test_status_change_notification_links_to_dashboard(self):
        self.admin.post(f"{API}/orders/{self.order.pk}/transition", {"to_status": "confirmed"}, format="json")
        n = Notification.objects.get(user=self.student_user)
        self.assertEqual(n.link, f"/dashboard/orders/{self.order.order_number}")
