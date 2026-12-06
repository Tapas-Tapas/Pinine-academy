from .middleware import get_request_id
from .models import AuditLog


def audit(actor, action, obj=None, target_type=None, target_id=None, before=None, after=None):
    """Record an admin change. Call inside the same transaction as the change."""
    AuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action,
        target_type=target_type or (obj._meta.label if obj is not None else ""),
        target_id=str(target_id if target_id is not None else getattr(obj, "pk", "")),
        before=before,
        after=after,
        request_id=get_request_id(),
    )
