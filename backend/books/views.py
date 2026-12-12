from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.pagination import CataloguePagination

from .models import Book, Chapter


class ChapterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chapter
        fields = ["id", "number", "title", "subject"]


class BookSerializer(serializers.ModelSerializer):
    in_stock = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            "id", "slug", "title", "subtitle", "category", "class_level", "subject", "useful_for", "author",
            "edition", "pages", "description", "price", "mrp", "in_stock", "cover_url", "cover_color", "is_featured",
            "series", "module", "module_to",
        ]

    def get_in_stock(self, obj):
        return obj.stock > 0


class BookViewSet(viewsets.ReadOnlyModelViewSet):
    """Public store. GET /books?category=neet&search=physics&ordering=price"""

    permission_classes = [AllowAny]
    serializer_class = BookSerializer
    pagination_class = CataloguePagination
    lookup_field = "slug"
    filterset_fields = ["category", "is_featured", "series"]
    search_fields = ["title", "subject", "class_level", "author", "series"]
    ordering_fields = ["price", "title", "created_at"]

    def get_queryset(self):
        qs = Book.objects.filter(is_active=True)
        if self.request.query_params.get("in_stock") == "1":
            qs = qs.filter(stock__gt=0)
        return qs

    @action(detail=True)
    def chapters(self, request, slug=None):
        book = self.get_object()
        return Response(ChapterSerializer(book.chapters.all(), many=True).data)
