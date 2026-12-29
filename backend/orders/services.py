"""Order rules.

* Prices always come from the database; anything the browser sends about price is ignored.
* The same idempotency key from the same student returns the same order (double taps, retries).
* Books are sold only as complete sets, one per student. An order of BULK_SETS sets or more is a
  bulk order: the student pays 75% in advance and the rest on delivery; otherwise 100% in advance.
  Payment is asked for only after we call and confirm the order.
"""
import secrets
import urllib.parse
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction


from books.models import BookSet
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

MAX_SETS = 500  # sets of one kind in one order (matches the orderitem_qty_range constraint)
BULK_SETS = 10
BULK_ADVANCE = Decimal("0.75")


def set_count(order):
    return sum(i.quantity for i in order.items.all() if i.book_set_id)


def is_bulk(order):
    return set_count(order) >= BULK_SETS


def advance_due(order):
    """What the student pays before we send the books: 100%, or 75% (rounded up to a rupee) for a bulk order."""
    if not is_bulk(order):
        return order.total
    return (order.total * BULK_ADVANCE).quantize(Decimal("1"), rounding="ROUND_CEILING")


def _order_number():
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "PA-" + "".join(secrets.choice(alphabet) for _ in range(6))


def place_order(user, items, details, idempotency_key):
    existing = Order.objects.filter(user=user, idempotency_key=idempotency_key).first()
    if existing:
        return existing, False

    if any(it.get("book_id") for it in items):
        raise AppError("sets_only", "Books are sold only as complete sets. Add a set for your class.")
    merged = {}
    for it in items:
        merged[it["set_id"]] = merged.get(it["set_id"], 0) + it["quantity"]
    if not merged:
        raise AppError("empty_order", "Add at least one set.")
    sets = BookSet.objects.in_bulk(list(merged.keys()))
    lines, subtotal = [], Decimal("0")
    for set_id, qty in merged.items():
        bs = sets.get(set_id)
        if not bs or not bs.is_active:
            raise AppError("set_unavailable", "One of the sets is no longer available.", fields={"set_id": set_id})
        if qty > MAX_SETS:
            raise AppError("too_many", f"You can order at most {MAX_SETS} of the {bs} in one order. For more, talk to us.")
        lines.append((bs, qty))
        subtotal += bs.price * qty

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
                [OrderItem(order=order, book_set=bs, title=str(bs), unit_price=bs.price, quantity=q) for bs, q in lines]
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
    adv = advance_due(order)
    lines += [
        f"Delivery: {'Free' if not order.shipping_fee else f'₹{order.shipping_fee:,.0f}'}",
        f"Total: ₹{order.total:,.0f}",
        f"Advance after you confirm: ₹{adv:,.0f}" + (f" (75%), ₹{order.total - adv:,.0f} on delivery" if adv != order.total else " (100%)"),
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

        order.status = to_status
        order.save(update_fields=["status", "updated_at"])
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
