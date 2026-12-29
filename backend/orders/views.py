from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.permissions import IsVerifiedStudent

from . import services
from .models import Order, OrderEvent, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["book_id", "book_set_id", "title", "unit_price", "quantity"]


class OrderEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderEvent
        fields = ["from_status", "to_status", "note", "created_at"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    events = OrderEventSerializer(many=True, read_only=True)
    # Payment policy: what to pay in advance after we confirm (100%, or 75% for 10 sets or more).
    is_bulk = serializers.SerializerMethodField()
    advance_due = serializers.SerializerMethodField()

    def get_is_bulk(self, obj):
        return services.is_bulk(obj)

    def get_advance_due(self, obj):
        return str(services.advance_due(obj))

    class Meta:
        model = Order
        fields = [
            "order_number", "status", "subtotal", "shipping_fee", "total", "payment_status", "payment_method",
            "name", "whatsapp", "address", "pin_code", "city", "state", "note", "courier", "tracking_number", "tracking_url",
            "items", "events", "is_bulk", "advance_due", "created_at",
        ]


class OrderLineIn(serializers.Serializer):
    # Books are sold only as sets. book_id is accepted here only so place_order can answer
    # an old browser cart with a clear message instead of a field error.
    set_id = serializers.IntegerField(min_value=1, required=False)
    book_id = serializers.IntegerField(min_value=1, required=False)
    quantity = serializers.IntegerField(min_value=1, max_value=services.MAX_SETS)

    def validate(self, data):
        if not data.get("set_id") and not data.get("book_id"):
            raise serializers.ValidationError("Choose a set.")
        return data


class PlaceOrderIn(serializers.Serializer):
    idempotency_key = serializers.RegexField(r"^[A-Za-z0-9_-]{8,64}$")
    items = OrderLineIn(many=True, allow_empty=False, max_length=30)
    name = serializers.CharField(max_length=120)
    whatsapp = serializers.RegexField(r"^\+?[0-9 ]{10,16}$")
    address = serializers.CharField(max_length=300)
    pin_code = serializers.RegexField(r"^[1-9][0-9]{5}$")
    city = serializers.CharField(max_length=80)
    state = serializers.CharField(max_length=60, required=False, allow_blank=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
    # Any price, total or discount fields the browser sends are not declared, so they are dropped.


class OrderViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = OrderSerializer
    lookup_field = "order_number"
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # A student only ever sees their own orders; anyone else's number returns "not found".
        return Order.objects.filter(user=self.request.user).prefetch_related("items", "events")

    def get_permissions(self):
        if self.action == "create":
            return [IsVerifiedStudent()]
        return super().get_permissions()

    def get_throttles(self):
        self.throttle_scope = "orders" if self.action == "create" else None
        return super().get_throttles()

    def create(self, request):
        ser = PlaceOrderIn(data=request.data)
        ser.is_valid(raise_exception=True)
        d = dict(ser.validated_data)
        key, items = d.pop("idempotency_key"), d.pop("items")
        order, created = services.place_order(request.user, items, d, key)
        body = OrderSerializer(order).data
        body["whatsapp_url"] = services.whatsapp_url(order)
        body["whatsapp_message"] = services.whatsapp_message(order)
        return Response(body, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def cancel(self, request, order_number=None):
        order = self.get_object()
        order = services.transition(order.pk, Order.Status.CANCELLED, request.user, "Cancelled by student", by_admin=False)
        return Response(OrderSerializer(order).data)
