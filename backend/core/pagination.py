from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class CataloguePagination(StandardPagination):
    """The book store loads the whole catalogue at once (one book per printed module)."""

    max_page_size = 400
