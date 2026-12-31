from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.database.database import (
    getDb,
)

DatabaseDependence = Annotated[Session, Depends(getDb)]
"""Dependency Injection for injecting the database into a function"""