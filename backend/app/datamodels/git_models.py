from pydantic import BaseModel, Field, AwareDatetime, BeforeValidator, ConfigDict
from typing import Annotated

from ..core.config import ensure_utc


class GitBranch(BaseModel):
    """Git branch model to store details of a branch in repo"""
    model_config = ConfigDict(from_attributes=True)

    branch_name : Annotated[str, Field()]
    