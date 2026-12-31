from typing import Annotated

from fastapi import Depends
from pygit2 import Repository, Tree
from sqlalchemy.orm import Session
from app.api.dependencymanagers.GitDependencies import (
    getGitUser,
    getRepoFromSlug,
    getRepoTree,
)

from app.api.dependencymanagers.ProjectDependencies import (
    getProjectDep,
    checkProjectAccessDep,
)
from app.api.dependencymanagers.UserDependencies import (
    getCurrentUser,
    getCurrentActiveUser,
)

from app.api.dependencymanagers.GithubDependencies import (
    getCurrentGithubUser,
    getProjectGithubLink, getProjectLeadGithubUser,
)
from app.api.dependencymanagers.TeamDependencies import (
    getTeamDep,
    checkTeamAccess,
    checkTeamLead,
)
from app.database.database import (
    getDb,
)
from app.datamodels.github_models import GithubUser, GithubRepo
from app.datamodels.project import ProjectRead
from app.datamodels.team import TeamRole, TeamInfo
from app.datamodels.user import User

DatabaseDependence = Annotated[Session, Depends(getDb)]
"""Dependency Injection for injecting the database into a function"""

# Users
CurrentUserDependence = Annotated[User, Depends(getCurrentUser)]
"""Dependency Injection for injection the User from OAuth2 token"""

CurrentActiveUserDependence = Annotated[User,Depends(getCurrentActiveUser)]
"""Dependency Injection for injection the User from OAuth2 token only if he is active"""

# Teams
TeamDependence = Annotated[TeamInfo, Depends(getTeamDep)]
"""Dependency to get TeamInfo from slug"""

TeamAccessDependence = Annotated[User, Depends(checkTeamAccess)]
"""Dependency to check if user has to a team"""

TeamLeadDependence = Annotated[User, Depends(checkTeamLead)]
"""Dependency to check if current user is team lead"""


# Projects
ProjectDependence = Annotated[ProjectRead, Depends(getProjectDep)]
"""Dependency Injection for injecting the project from project slug in url"""

UserProjectAccessDependence = Annotated[tuple[bool, TeamRole], Depends(
    checkProjectAccessDep
)]
"""Dependency Injection that checks the if current user has access to a project and his level of access.\n
If private project and user has no access then raises forbidden error else allows.\n
Automatically checks if project is owned by a user or a team and injects the level of access."""


# Git
CurrentGitUserDependence = Annotated[User, Depends(getGitUser)]
"""Dependency Injection for Injecting user from Git header"""

RepositoryDependence = Annotated[Repository, Depends(getRepoFromSlug)]
"""Returns git repo in storage/projects of project from project slug"""

RepoTreeDependence = Annotated[Tree, Depends(getRepoTree)]
"""Returns root tree of repo with given branch or commit"""

# GitHub
GithubUserDependence = Annotated[GithubUser, Depends(getCurrentGithubUser)]
"""Dependency to get current user's Github details stored in the database"""

GithubProjectLeadDependence = Annotated[GithubUser, Depends(getProjectLeadGithubUser)]
"""Dependency to get Github user details of Lead of a team"""

GithubRepoLinkDependence = Annotated[GithubRepo, Depends(getProjectGithubLink)]
"""Dependency to get project link with GitHub repo.\n
Only Allows LEAD and CONTRIBUTOR to access"""