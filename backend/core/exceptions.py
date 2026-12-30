"""One error format for the whole API:

    {"error": {"code": "...", "message": "...", "fields": {...}, "request_id": "..."}}
"""
import logging

from django.core.exceptions import ObjectDoesNotExist, PermissionDenied, ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .middleware import get_request_id

log = logging.getLogger(__name__)


class AppError(exceptions.APIException):
    """A business-rule refusal with a stable machine-readable code."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid_request"
    default_detail = "The request could not be completed."

    def __init__(self, code, message, status_code=None, fields=None):
        super().__init__(detail=message, code=code)
        self.code = code
        self.fields = fields or {}
        if status_code:
            self.status_code = status_code


def _error(code, message, http_status, fields=None):
    return Response(
        {"error": {"code": code, "message": message, "fields": fields or {}, "request_id": get_request_id()}},
        status=http_status,
    )


def api_exception_handler(exc, context):
    if isinstance(exc, AppError):
        return _error(exc.code, str(exc.detail), exc.status_code, exc.fields)
    if isinstance(exc, DjangoValidationError):
        fields = exc.message_dict if hasattr(exc, "message_dict") else {"non_field_errors": exc.messages}
        return _error("invalid", "Some fields are not valid.", 400, fields)
    # A record looked up by id in a service (order, attempt...) that does not exist is a 404, not a crash.
    if isinstance(exc, (Http404, ObjectDoesNotExist)):
        return _error("not_found", "Not found.", 404)
    if isinstance(exc, PermissionDenied):
        return _error("forbidden", "You do not have access to this.", 403)

    response = exception_handler(exc, context)
    if response is None:
        log.exception("unhandled_error", extra={"view": context.get("view").__class__.__name__})
        return _error("server_error", "Something went wrong. Quote this request ID to support.", 500)

    if isinstance(exc, exceptions.ValidationError):
        data = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        return _error("invalid", "Some fields are not valid.", 400, data)
    if isinstance(exc, exceptions.Throttled):
        return _error("rate_limited", f"Too many requests. Try again in {exc.wait or 60:.0f} seconds.", 429)
    if isinstance(exc, exceptions.ParseError):
        return _error("parse_error", "The request body is not valid JSON.", 400)
    code = getattr(exc, "default_code", "error")
    return _error(code, _plain(exc.detail), response.status_code)


def _plain(detail):
    """One readable sentence from a DRF detail. Token errors carry a dict or list of
    ErrorDetail objects, whose str() would show Python internals to the client."""
    if isinstance(detail, dict):
        detail = detail.get("detail") or next(iter(detail.values()), "")
    if isinstance(detail, (list, tuple)):
        detail = detail[0] if detail else ""
    if isinstance(detail, (dict, list, tuple)):
        return _plain(detail)
    return str(detail) or "Request failed."
