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
            body=f"Total ₹{order.total:,.0f}.", link=f"/orders/{order.order_number}",
            dedupe_key=f"order:{order.pk}:{order.status}", email=order.status in (S.CONFIRMED, S.SHIPPED),
        )
