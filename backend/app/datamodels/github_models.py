from enum import Enum
from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    AwareDatetime,
    field_validator,
    BeforeValidator,
)
from typing import Annotated

from app.core.config import ensure_utc
from app.core.security import decrypt, createUUID


class GithubConnectionStatus(str, Enum):
    ACTIVE = "active"
    REVOKED = "revoked"
    RECONNECT = "reconnect"

class GithubSyncStatus(str, Enum):
    UP_TO_DATE = "up_to_date"
    SYNCING = "syncing"
    RECONNECT = "reconnect"
    RESYNC = "resync"
    DIVERGED = "diverged"

class GithubUser(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True) # To make sure field validators are not applied when creating directly

    connection_id: Annotated[str, Field()]
    user_id: Annotated[str, Field()]
    github_user_id: Annotated[int, Field()]
    github_username: Annotated[str, Field()]
    installation_id: Annotated[int|None, Field()]
    user_access_token: Annotated[str|None, Field(validation_alias="encrypted_user_access_token")]
    # Since encrypted tokens are stored we have to ask field validators to use them
    user_access_token_expiry: Annotated[AwareDatetime|None, BeforeValidator(ensure_utc)]
    refresh_token: Annotated[str|None, Field(validation_alias="encrypted_refresh_token")]
    refresh_token_expiry: Annotated[AwareDatetime|None, BeforeValidator(ensure_utc)]
    status: Annotated[GithubConnectionStatus, Field()]
    created_at: Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    updated_at: Annotated[AwareDatetime, BeforeValidator(ensure_utc)]

    @field_validator("user_access_token", mode="before")
    @classmethod
    def decryptAccessToken(cls, value:str|None):
        if value is not None:
            return decrypt(value)
        return None

    @field_validator("refresh_token", mode="before")
    @classmethod
    def decryptRefreshToken(cls, value: str|None):
        if value is not None:
            return decrypt(value)
        return None


class GithubRepoLinkless(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    link_id: Annotated[str|None, Field()] = None
    project_id: Annotated[str|None, Field()] = None
    linked_by: Annotated[str|None, Field()] = None
    github_repo_id: Annotated[int, Field()]
    github_repo_name: Annotated[str, Field()]
    default_branch: Annotated[str, Field()]
    is_private_github: Annotated[bool, Field()]
    sync_status: Annotated[GithubSyncStatus|None, Field()] = None
    github_ahead_count: Annotated[int|None, Field()] = None
    github_behind_count: Annotated[int|None, Field()] = None
    last_synced_commit: Annotated[str|None, Field()] = None
    last_synced_at: Annotated[AwareDatetime|None, BeforeValidator(ensure_utc)] = None
    created_at: Annotated[AwareDatetime|None, BeforeValidator(ensure_utc)] = None
    updated_at: Annotated[AwareDatetime|None, BeforeValidator(ensure_utc)] = None

class GithubRepoSafe(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    link_id: Annotated[str, Field()]
    project_id: Annotated[str, Field()]
    linked_by: Annotated[str | None, Field()] = None
    github_repo_id: Annotated[int, Field()]
    github_repo_name: Annotated[str, Field()]
    default_branch: Annotated[str, Field()]
    is_private_github: Annotated[bool, Field()]
    sync_status: Annotated[GithubSyncStatus, Field()]
    github_ahead_count: Annotated[int, Field()]
    github_behind_count: Annotated[int, Field()]
    last_synced_commit: Annotated[str, Field()]
    last_synced_at: Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    created_at: Annotated[AwareDatetime, BeforeValidator(ensure_utc)]
    updated_at: Annotated[AwareDatetime, BeforeValidator(ensure_utc)]

class GithubRepo(GithubRepoSafe):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class GithubRepoAdd(BaseModel):
    link_id: Annotated[str, Field(default_factory=createUUID)]
    github_repo_id: Annotated[int, Field()]