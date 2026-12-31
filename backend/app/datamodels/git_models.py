from typing import Annotated, Literal
from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    AwareDatetime,
    BeforeValidator,
    field_validator,
)
from datetime import datetime
from pygit2 import Signature

from app.core.config import ensure_utc


class GitBranch(BaseModel):
    """Git branch model to store details of a branch in repo"""
    model_config = ConfigDict(from_attributes=True)

    branch_name : Annotated[str, Field()]

class GitCommit(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: Annotated[str, Field()]
    author: Annotated[str, Field()]
    commiter: Annotated[str, Field()]
    commit_time : Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    message: Annotated[str|None, Field()] =  None
    parent_ids : Annotated[list[str], Field()]

    # We only take name of the author and commiter instead of the entire signature
    @field_validator("author", mode="before")
    @classmethod
    def getAuthorName(cls, author: Signature):
        return author.name

    @field_validator("commiter", mode="before")
    @classmethod
    def getCommiterName(cls, commiter: Signature):
        return commiter.name

class GitTreeEntry(BaseModel):
    name : str
    path : str
    type : Literal["folder", "file"]
    sha : str
    # size : int|None = None

class GitTreeLayer(BaseModel):
    # commit : str
    path : str
    entries : list[GitTreeEntry]