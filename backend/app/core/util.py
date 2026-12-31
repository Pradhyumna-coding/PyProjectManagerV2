from datetime import datetime, timezone

def nowUTC() -> datetime:
    """Return the current UTC time (used for created_at / updated_at)."""
    return datetime.now(timezone.utc)

def formatISO8601(dt:datetime):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def ensure_utc(dt: datetime|None) -> datetime|None:
    """Makes sure all datetime used is in UTC timezone

    Args:
        dt : Datetime object

    Returns:
        The same dt object making sure it is in UTC timezone if timezone does not exist
    """
    if not dt:
        return None

    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt

def datetimeFromTimestamp(v: int|float):
    return datetime.fromtimestamp(v, timezone.utc)