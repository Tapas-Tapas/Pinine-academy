"""Order rules.

* Prices always come from the database; anything the browser sends about price is ignored.
* The same idempotency key from the same student returns the same order (double taps, retries).
* Stock drops only when an admin confirms; cancelling a confirmed order puts it back.
"""
import secrets
import urllib.parse
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F

from books.models import Book
from core.audit import audit
from core.exceptions import AppError

from .models import Order, OrderEvent, OrderItem

S = Order.Status
TRANSITIONS = {
    S.PENDING: {S.CONTACTED, S.CONFIRMED, S.CANCELLED},
    S.CONTACTED: {S.CONFIRMED, S.CANCELLED},
    S.CONFIRMED: {S.PACKED, S.CANCELLED},
    S.PACKED: {S.SHIPPED, S.CANCELLED},
    S.SHIPPED: {S.DELIVERED},
    S.DELIVERED: set(),
    S.CANCELLED: set(),
}
STUDENT_CANCELLABLE = {S.PENDING, S.CONTACTED}


def _order_number():
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "PA-" + "".join(secrets.choice(alphabet) for _ in range(6))


def place_order(user, items, details, idempotency_key):
    existing = Order.objects.filter(user=user, idempotency_key=idempotency_key).first()
    if existing:
        return existing, False

    merged = {}
    for it in items:
        merged[it["book_id"]] = merged.get(it["book_id"], 0) + it["quantity"]
    if not merged:
        raise AppError("empty_order", "Add at least one book.")
    books = Book.objects.in_bulk(list(merged.keys()))
    lines, subtotal = [], Decimal("0")
    for book_id, qty in merged.items():
        book = books.get(book_id)
        if not book or not book.is_active:
            raise AppError("book_unavailable", "One of the books is no longer available.", fields={"book_id": book_id})
        if qty > 20:
            raise AppError("too_many", f"You can order at most 20 copies of {book.title}.")
        if qty > book.stock:
            raise AppError("out_of_stock", f"Only {book.stock} copies of {book.title} are left.", fields={"book_id": book_id})
        lines.append((book, qty))
        subtotal += book.price * qty

    shipping = Decimal("0") if subtotal >= settings.FREE_DELIVERY_THRESHOLD else Decimal(settings.SHIPPING_FEE)
    try:
        with transaction.atomic():
            for _ in range(5):
                number = _order_number()
                if not Order.objects.filter(order_number=number).exists():
                    break
            order = Order.objects.create(
                order_number=number, user=user, idempotency_key=idempotency_key,
                subtotal=subtotal, shipping_fee=shipping, total=subtotal + shipping, **details,
            )
            OrderItem.objects.bulk_create(
                [OrderItem(order=order, book=b, title=b.title, unit_price=b.price, quantity=q) for b, q in lines]
            )
            OrderEvent.objects.create(order=order, to_status=S.PENDING, actor=user, note="Placed on website")
    except IntegrityError:
        # A concurrent request with the same key won the race.
        return Order.objects.get(user=user, idempotency_key=idempotency_key), False
    return order, True


def whatsapp_message(order):
    lines = [f"New book order {order.order_number} – Pinene Academy", ""]
    for it in order.items.all():
        lines.append(f"• {it.title} × {it.quantity} = ₹{it.unit_price * it.quantity:,.0f}")
    lines += [
        f"Delivery: {'Free' if not order.shipping_fee else f'₹{order.shipping_fee:,.0f}'}",
        f"Total: ₹{order.total:,.0f}",
        "",
        f"Name: {order.name}",
        f"WhatsApp: {order.whatsapp}",
        f"Address: {order.address}, {order.city}{', ' + order.state if order.state else ''} – {order.pin_code}",
    ]
    if order.note:
        lines.append(f"Note: {order.note}")
    return "\n".join(lines)


def whatsapp_url(order):
    number = "".join(ch for ch in settings.OWNER_WHATSAPP_NUMBER if ch.isdigit())
    return f"https://wa.me/{number}?text={urllib.parse.quote(whatsapp_message(order))}"


def transition(order_id, to_status, actor, note="", by_admin=True):
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        frm = order.status
        if to_status == frm:
            return order  # repeated click: nothing to do
        if to_status not in TRANSITIONS[frm]:
            raise AppError("bad_transition", f"An order that is {order.get_status_display().lower()} cannot move to {to_status}.", 409)
        if not by_admin and (to_status != S.CANCELLED or frm not in STUDENT_CANCELLABLE):
            raise AppError("cannot_cancel", "This order can no longer be cancelled online. Message us on WhatsApp.", 409)

        if to_status == S.CONFIRMED and not order.stock_decremented:
            items = list(order.items.all())
            books = {b.pk: b for b in Book.objects.select_for_update().filter(pk__in=[i.book_id for i in items])}
            short = [i.title for i in items if books[i.book_id].stock < i.quantity]
            if short:
                raise AppError("out_of_stock", "Not enough stock to confirm: " + ", ".join(short), 409)
            for i in items:
                b = books[i.book_id]
                b.stock -= i.quantity
                b.save(update_fields=["stock", "updated_at"])
            order.stock_decremented = True
        if to_status == S.CANCELLED and order.stock_decremented:
            for i in order.items.all():
                Book.objects.filter(pk=i.book_id).update(stock=F("stock") + i.quantity)
            order.stock_decremented = False

        order.status = to_status
        order.save(update_fields=["status", "stock_decremented", "updated_at"])
        OrderEvent.objects.create(order=order, from_status=frm, to_status=to_status, note=note[:300], actor=actor)
        if by_admin:
            audit(actor, "order.transition", order, before={"status": frm}, after={"status": to_status, "note": note})
    _notify_student(order)
    return order


def _notify_student(order):
    from notices.services import notify_user

    labels = {
        S.CONFIRMED: "Your order is confirmed",
        S.PACKED: "Your order is packed",
        S.SHIPPED: "Your order has shipped",
        S.DELIVERED: "Your order was delivered",
        S.CANCELLED: "Your order was cancelled",
    }
    if order.status in labels:
        notify_user(
            order.user, kind="order", title=f"{labels[order.status]} ({order.order_number})",
            body=f"Total ₹{order.total:,.0f}.", link=f"/dashboard/orders/{order.order_number}",
            dedupe_key=f"order:{order.pk}:{order.status}", email=order.status in (S.CONFIRMED, S.SHIPPED),
        )


TRACKING_FIELDS = ("courier", "tracking_number", "tracking_url")


def post_update(order_id, actor, note="", tracking=None):
    """Add a note to the order's history, and/or set its courier details, without changing its status.

    The student sees the note on their order page and gets a notification. Saving
    tracking details for the first time also sends an email.
    """
    from notices.services import notify_user

    note = (note or "").strip()[:300]
    tracking = {k: (v or "").strip() for k, v in (tracking or {}).items() if k in TRACKING_FIELDS}
    url = tracking.get("tracking_url")
    if url and not url.lower().startswith(("https://", "http://")):
        raise AppError("invalid", "The tracking link must start with https://.")
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        before = {k: getattr(order, k) for k in tracking}
        changed = {k: v for k, v in tracking.items() if before[k] != v}
        if not note and not changed:
            raise AppError("invalid", "Write an update or change the courier details.")
        if order.status == S.CANCELLED:
            raise AppError("invalid", "This order was cancelled.", 409)
        had_tracking = bool(order.tracking_number or order.tracking_url)
        for k, v in changed.items():
            setattr(order, k, v)
        if changed:
            order.save(update_fields=[*changed, "updated_at"])
        if not note and changed:
            bits = [order.courier, order.tracking_number and f"tracking number {order.tracking_number}"]
            note = "Courier details: " + ", ".join(b for b in bits if b) if any(bits) else "Courier details removed"
        ev = OrderEvent.objects.create(order=order, from_status=order.status, to_status=order.status, note=note, actor=actor)
        audit(actor, "order.update", order, before=before, after={**changed, "note": note})
        first_tracking = not had_tracking and bool(order.tracking_number or order.tracking_url)
        notify_user(
            order.user, kind="order", title=f"Update on your order {order.order_number}", body=note,
            link=f"/dashboard/orders/{order.order_number}", dedupe_key=f"order:{order.pk}:event:{ev.pk}",
            email=first_tracking,
        )
    return Order.objects.prefetch_related("items", "events").select_related("user").get(pk=order.pk)
