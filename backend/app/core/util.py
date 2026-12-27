from datetime import datetime, timezone

def nowUTC() -> datetime:
    """Return the current UTC time (used for created_at / updated_at)."""
    return datetime.now(timezone.utc)