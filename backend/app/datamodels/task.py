from pydantic import BaseModel, Field, AwareDatetime, BeforeValidator, ConfigDict
from typing import Annotated
from enum import Enum

from app.core.config import ensure_utc
from app.core.security import createUUID

class TaskStatus(str,Enum):
    COMPLETED="completed"
    IN_PROGRESS="in_progress"
    NOT_STARTED="not_started"
class TaskPriority(str,Enum):
    HIGH="high"
    MEDIUM="medium"
    LOW="low"

class TaskCreate(BaseModel):
    """Model to create a Task"""
    model_config = ConfigDict(from_attributes=True)

    task_id:Annotated[str,Field(default_factory=createUUID)]
    project_id:Annotated[str,Field(min_length=1,max_length=100)]
    title:Annotated[str,Field(min_length=1,max_length=100)]
    description:Annotated[str,Field(min_length=1,max_length=1000)]
    assigned_to:Annotated[str|None,Field(min_length=1,max_length=100)] = None
    priority : Annotated[TaskPriority, Field()]
    status : Annotated[TaskStatus, Field()]

class Task(BaseModel):
    """Model to represent a Task in database"""
    model_config = ConfigDict(from_attributes=True)

    task_id:Annotated[str,Field(min_length=1,max_length=100)]
    project_id:Annotated[str,Field(min_length=1,max_length=100)]
    title:Annotated[str,Field(min_length=1,max_length=100)]
    description:Annotated[str,Field(min_length=1,max_length=1000)]
    assigned_to:Annotated[str|None,Field(min_length=1,max_length=100)] = None
    created_at:Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    updated_at:Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    created_by:Annotated[str|None, Field(min_length=1,max_length=100)] = None
    priority : Annotated[TaskPriority, Field()]
    status : Annotated[TaskStatus, Field()]

class TaskModify(BaseModel):
    """Model used for modifying a task in database"""
    model_config = ConfigDict(from_attributes=True)

    title:Annotated[str|None,Field(min_length=1,max_length=100)] = None
    description:Annotated[str|None,Field(min_length=1,max_length=1000)] = None
    assigned_to:Annotated[str|None,Field(min_length=1,max_length=100)] = None
    priority : Annotated[TaskPriority|None, Field()] = None
    status : Annotated[TaskStatus|None, Field()] = None