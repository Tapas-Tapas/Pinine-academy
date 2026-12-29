from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.pagination import CataloguePagination

from .models import Book, BookSet, Chapter


class ChapterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chapter
        fields = ["id", "number", "title", "subject"]


class BookSerializer(serializers.ModelSerializer):
    class Meta:
        model = Book
        fields = [
            "id", "slug", "title", "subtitle", "category", "class_level", "subject", "useful_for", "author",
            "edition", "pages", "description", "cover_url", "cover_color",
            "series", "module", "module_to",
        ]


class BookViewSet(viewsets.ReadOnlyModelViewSet):
    """The books in the sets. GET /books?category=neet&search=physics"""

    permission_classes = [AllowAny]
    serializer_class = BookSerializer
    pagination_class = CataloguePagination
    lookup_field = "slug"
    filterset_fields = ["category", "series"]
    search_fields = ["title", "subject", "class_level", "author", "series"]
    ordering_fields = ["title", "created_at"]

    def get_queryset(self):
        return Book.objects.filter(is_active=True)

    @action(detail=True)
    def chapters(self, request, slug=None):
        book = self.get_object()
        return Response(ChapterSerializer(book.chapters.all(), many=True).data)


class BookSetSerializer(serializers.ModelSerializer):
    class Meta:
        model = BookSet
        fields = ["id", "kind", "class_level", "name", "subjects", "volumes", "price"]


class BookSetViewSet(viewsets.ReadOnlyModelViewSet):
    """Public price list of the book sets. GET /book-sets"""

    permission_classes = [AllowAny]
    serializer_class = BookSetSerializer
    pagination_class = None
    queryset = BookSet.objects.filter(is_active=True)
