import re

from rest_framework.throttling import ScopedRateThrottle

_RATE = re.compile(r"^(\d+)/(\d*)(s|sec|m|min|h|hour|d|day)$")
_UNITS = {"s": 1, "sec": 1, "m": 60, "min": 60, "h": 3600, "hour": 3600, "d": 86400, "day": 86400}


class ScopedThrottle(ScopedRateThrottle):
    """ScopedRateThrottle that also understands rates like "3/10min"."""

    def parse_rate(self, rate):
        if rate is None:
            return (None, None)
        m = _RATE.match(rate)
        if not m:
            raise ValueError(f"Bad throttle rate {rate!r}")
        num, mult, unit = m.groups()
        return int(num), int(mult or 1) * _UNITS[unit]
