from typing import Annotated, Literal
from pydantic import BaseModel, Field, ConfigDict


class GitBranch(BaseModel):
    """Git branch model to store details of a branch in repo"""
    model_config = ConfigDict(from_attributes=True)

    branch_name : Annotated[str, Field()]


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