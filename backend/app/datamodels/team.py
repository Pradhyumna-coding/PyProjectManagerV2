from pydantic import BaseModel, Field, AwareDatetime, BeforeValidator, ConfigDict
from typing import Annotated
from enum import Enum

from app.core.config import ensure_utc
from app.core.security import createUUID

class TeamInfo(BaseModel):
    """ Pydantic model for Team Full info """
    
    """ allows reading of pydantic models using dot operator"""
    model_config = ConfigDict(from_attributes=True)
    
    team_name : Annotated[str,Field(min_length = 1,max_length = 100)]
    team_id : Annotated[str,Field()]
    slug : Annotated[str,Field(min_length = 1,max_length = 100)]
    team_lead_id : Annotated[str,Field(min_length = 1,max_length = 100)]
    description : Annotated[str,Field(min_length = 1,max_length = 1000)]
    created_at : Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    created_by : Annotated[str, Field()]

class TeamCreate(BaseModel):
    """ Pydantic model for creating team """
    model_config = ConfigDict(from_attributes=True)

    team_id : Annotated[str,Field(default_factory=createUUID)]
    team_name : Annotated[str,Field(min_length = 1,max_length = 100)]
    slug : Annotated[str,Field(min_length = 1,max_length = 100)]
    description : Annotated[str,Field(min_length = 1,max_length = 1000)]

class TeamUpdate(BaseModel):
    """ Pydantic model for updating team """
    team_name: Annotated[str | None, Field(min_length=1, max_length=100)] = None
    description: Annotated[str | None, Field(max_length=500)] = None

class TeamRole(str, Enum):
    LEAD = "lead"
    CONTRIBUTOR = "contributor"
    READER =  "reader"
    DEFAULT = "default"
    
class TeamMembersAdd(BaseModel):
    """ Pydantic model for adding team members """
    model_config = ConfigDict(from_attributes=True)
    id : Annotated[str,Field(default_factory=createUUID)]
    user_id : Annotated[str,Field(min_length = 1,max_length = 100)]
    role : Annotated[TeamRole,Field()]

class TeamMembersInfo(TeamMembersAdd):
    """ Pydantic model for team members info """
    
    """ allows reading of pydantic models using dot operator"""
    model_config = ConfigDict(from_attributes=True)

    id : Annotated[str,Field()]
    team_id : Annotated[str,Field(min_length = 1,max_length = 100)]
    joined_at : Annotated[AwareDatetime, BeforeValidator(ensure_utc)]

class TeamMemberUpdate(BaseModel):
    """ Pydantic model for updating team_member info"""
    role : Annotated[TeamRole | None,Field()] = None
 
