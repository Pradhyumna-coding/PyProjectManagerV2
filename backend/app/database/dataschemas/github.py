from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, String, Integer, Enum
from sqlalchemy.orm import Mapped, mapped_column

from app.core.util import nowUTC
from app.database.dataschemas.base import Base
from app.datamodels.github_models import GithubConnectionStatus, GithubSyncStatus


class GithubUser(Base):
    __tablename__ = "github_user_connections"

    connection_id : Mapped[str] = mapped_column(primary_key=True)
    user_id : Mapped[str] = mapped_column(
        ForeignKey("users.user_id", ondelete="CASCADE"), index=True, nullable=False, unique=True
    )
    github_user_id : Mapped[int] = mapped_column(Integer, unique=True)
    github_username : Mapped[str] = mapped_column(String, unique=True)
    installation_id : Mapped[int] = mapped_column(Integer, nullable=True, unique=True)

    encrypted_user_access_token : Mapped[str] = mapped_column(String, nullable=True)
    user_access_token_expiry : Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    encrypted_refresh_token : Mapped[str] = mapped_column(String, nullable=True)
    refresh_token_expiry : Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    status: Mapped[GithubConnectionStatus] = mapped_column(Enum(GithubConnectionStatus), nullable=False)

    created_at:Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at:Mapped[datetime] = mapped_column(DateTime(timezone=True), onupdate=nowUTC, default=nowUTC)


class GithubRepo(Base):
    __tablename__ = "github_project_links"

    link_id : Mapped[str] = mapped_column(primary_key=True)
    project_id:Mapped[str] = mapped_column(
        ForeignKey("projects.project_id", ondelete="CASCADE"),nullable=False, unique=True
    )
    linked_by:Mapped[str] = mapped_column(
        ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True,
    )
    installation_id : Mapped[int] = mapped_column(
        ForeignKey("github_user_connections.installation_id", ondelete="CASCADE"), nullable=False
    )
    github_repo_id : Mapped[int] = mapped_column(Integer, unique=True, )
    github_repo_name : Mapped[str] = mapped_column(String, unique=True)
    # We store the full name

    default_branch : Mapped[str] = mapped_column(String, )
    is_private_github : Mapped[bool] = mapped_column(Boolean)

    sync_status : Mapped[GithubSyncStatus] = mapped_column(Enum(GithubSyncStatus))

    github_ahead_count:Mapped[int] = mapped_column(Integer, default=0)
    github_behind_count:Mapped[int] = mapped_column(Integer, default=0)

    last_synced_commit : Mapped[str] = mapped_column(String, nullable=True)
    last_synced_at:Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), onupdate=nowUTC, default=nowUTC)
