from pathlib import Path as FilePath

from pygit2 import GitError, Repository, Tree
from typing import Annotated

from fastapi import HTTPException, Query, Depends
from fastapi.security import HTTPBasic
from starlette import status
from starlette.requests import Request

from app.api.dependencies import (
    DatabaseDependence,
)
from app.api.dependencymanagers.ProjectDependencies import (
    ProjectDependence,
    UserProjectAccessDependence,
)
from app.api.dependencymanagers.UserDependencies import authenticateUser
from app.core.config import BASE_PROJECTS_FOLDER
from app.datamodels.user import User
from app.git_services.git_service import getRepo

httpSecurity =  HTTPBasic(auto_error=False)


async def getGitUser(db:DatabaseDependence,request:Request):
    """Authenticator for git users.\n
    This is used when user uses `git` to communicate with the server as git does not use JWT tokens.\n
    `git` uses HTTP Basics to send the user and password that is verified.
    However, if the username or password are wrong or do not exist it raises an HTTP Exception with "WWW-Authenticate" header so that git can ask user to login.\n
    We use FastAPI's HTTPBasic to parse the raw request and give the credentials


    Args:
        db: Injected Database Session
        request : The raw request sent to the server

    Returns:
        User model containing all the details of the user

    Raises:
        HTTPException:  With 401 UNAUTHORIZED error if the username or password are wrong
    """
    unauthorizedError = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid username or password",
        headers={"WWW-Authenticate": 'Basic realm="Git"'} #Specific header required to tell git to ask user to login
    )

    credentials = await httpSecurity(request)
    if not credentials:
        raise unauthorizedError

    user = authenticateUser(db,credentials.username, credentials.password)
    if not user:
        raise unauthorizedError

    return user


def repoPath(slug: str) -> FilePath:
    """Return the bare repo path: storage/projects/<slug>.git."""
    return BASE_PROJECTS_FOLDER / f"{slug}.git"


def getRepoFromSlug(
    project:ProjectDependence,
    accessLevel:UserProjectAccessDependence,
    ):
    path = repoPath(project.slug)
    if not path.exists():
        raise HTTPException(
            status_code = status.HTTP_404_NOT_FOUND,
            detail="Project repository not found"
        )

    with getRepo(path) as repo:
        if repo.is_empty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Repository is empty"
            )
        yield repo


RepositoryDependence = Annotated[Repository, Depends(getRepoFromSlug)]
"""Dependency Injection for Injecting user from Git header"""

def getRepoTree(
    project: ProjectDependence,
    repo : RepositoryDependence,
    branch: Annotated[str | None, Query()] = None,
    commitSha: Annotated[str | None, Query(alias="commit")] = None,
):
    if not branch:
        branch = project.default_branch

    if repo.is_empty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Repository is empty"
        )

    try:
        if commitSha:
            commit = repo.revparse_single(commitSha)
        else:
            commit = repo.revparse_single(branch)
    except GitError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Branch or Commit not found"
        )

    return commit.tree


CurrentGitUserDependence = Annotated[User, Depends(getGitUser)]
"""Returns git repo in storage/projects of project from project slug"""

RepoTreeDependence = Annotated[Tree, Depends(getRepoTree)]
"""Returns root tree of repo with given branch or commit"""