from django.conf import settings
from django.db import models
from django.db.models import Q


class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending (sent on WhatsApp)"
        CONTACTED = "contacted", "Contacted"
        CONFIRMED = "confirmed", "Confirmed"
        PACKED = "packed", "Packed"
        SHIPPED = "shipped", "Shipped"
        DELIVERED = "delivered", "Delivered"
        CANCELLED = "cancelled", "Cancelled"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid"
        PAID = "paid"
        REFUNDED = "refunded"

    order_number = models.CharField(max_length=20, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders")
    idempotency_key = models.CharField(max_length=64)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING, db_index=True)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    shipping_fee = models.DecimalField(max_digits=8, decimal_places=2)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID)
    payment_method = models.CharField(max_length=30, default="whatsapp_manual")
    name = models.CharField(max_length=120)
    whatsapp = models.CharField(max_length=20)
    address = models.CharField(max_length=300)
    pin_code = models.CharField(max_length=6)
    city = models.CharField(max_length=80)
    state = models.CharField(max_length=60, blank=True)
    note = models.CharField(max_length=500, blank=True)
    # Filled in by the admin when the parcel is handed to a courier; the student sees them.
    # db_default keeps inserts from older code (which doesn't know these columns) working during a deploy.
    courier = models.CharField(max_length=60, blank=True, default="", db_default="")
    tracking_number = models.CharField(max_length=60, blank=True, default="", db_default="")
    tracking_url = models.URLField(max_length=300, blank=True, default="", db_default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "idempotency_key"], name="order_idempotency_unique"),
            models.CheckConstraint(condition=Q(total__gte=0) & Q(subtotal__gte=0), name="order_amounts_nonneg"),
            models.CheckConstraint(condition=Q(pin_code__regex=r"^[1-9][0-9]{5}$"), name="order_pin_valid"),
        ]

    def __str__(self):
        return self.order_number


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    # A line is either one book (orders placed before books were sold as sets) or one book set.
    book = models.ForeignKey("books.Book", on_delete=models.PROTECT, related_name="+", null=True, blank=True)
    book_set = models.ForeignKey("books.BookSet", on_delete=models.PROTECT, related_name="+", null=True, blank=True)
    title = models.CharField(max_length=200)  # snapshot at order time
    unit_price = models.DecimalField(max_digits=8, decimal_places=2)  # snapshot at order time
    quantity = models.PositiveSmallIntegerField()  # copies of a book, or sets (one per student)

    class Meta:
        constraints = [
            # Up to 20 copies of a book; up to MAX_SETS sets of one kind (a school orders one per student).
            models.CheckConstraint(
                condition=Q(quantity__gte=1) & (Q(book__isnull=True) | Q(quantity__lte=20)) & Q(quantity__lte=500),
                name="orderitem_qty_range",
            ),
            models.CheckConstraint(
                condition=(Q(book__isnull=False) & Q(book_set__isnull=True)) | (Q(book__isnull=True) & Q(book_set__isnull=False)),
                name="orderitem_book_xor_set",
            ),
            models.UniqueConstraint(fields=["order", "book"], name="orderitem_book_once"),
            models.UniqueConstraint(fields=["order", "book_set"], name="orderitem_set_once"),
        ]


class OrderEvent(models.Model):
    """Status history: who moved the order, when, and why.

    An event whose from_status equals to_status is an update the admin posted
    without changing the status (for example "Courier delayed, arriving Monday").
    """

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12)
    note = models.CharField(max_length=300, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
