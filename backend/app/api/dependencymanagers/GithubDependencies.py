from typing import Annotated

from fastapi import HTTPException, Depends
from starlette import status

from app.api.dependencies import (
    DatabaseDependence,
)
from app.api.dependencymanagers.ProjectDependencies import (
    ProjectDependence,
    UserProjectAccessDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.core.util import nowUTC
from app.database.datamanagers.GithubDBManager import (
    getGithubUserDb,
    updateConnectionStatus, updateTokens, getRepoByProjectIdDb,
)
from app.database.datamanagers.UserDBManager import getUserById
from app.datamodels.github_models import GithubConnectionStatus, GithubUser, GithubRepo
from app.datamodels.team import TeamRole
from app.github_services.github_auth import refreshTokens


def getCurrentGithubUser(db:DatabaseDependence,currentUser:CurrentActiveUserDependence):
    """Function to get GitHub user details of current user
    This also checks that the access tokens have not expired
    and if they have, automatically refreshes and gives new tokens
    but if they cannot be refreshed raises error

    Args:
        currentUser: Injected Current Active user
        db: Injected Database session

    Returns:
        GithubUser of the user

    Raises:
        HTTPException HTTP_401_UNAUTHORIZED : The tokens of the user have expired or do not exist
        HTTPException HTTP_502_BAD_GATEWAY :  If the tokens could not be refreshed
    """
    githubUser = getGithubUserDb(db, currentUser.user_id)
    if (not githubUser or
            githubUser.status in [GithubConnectionStatus.RECONNECT, GithubConnectionStatus.REVOKED]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current User's GitHub is Not linked"
        )

    # Check for expiry of user access tokens
    currentTime = nowUTC()
    if githubUser.user_access_token_expiry < currentTime: # user token expired
        if githubUser.refresh_token_expiry < currentTime: # refresh token has also expired needs re-login
            updateConnectionStatus(
                db,
                GithubConnectionStatus.RECONNECT,
                githubUser.connection_id
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Current User's GitHub is Not linked"
            )

        try:
            res = refreshTokens(githubUser.refresh_token)
            updateTokens(db, res, githubUser.connection_id)
            return getGithubUserDb(db, currentUser.user_id)
        except: # We could have old tokens if too many requests were sent simultaneously
            newUser = getGithubUserDb(db, currentUser.user_id)
            if newUser and newUser.refresh_token!=githubUser.refresh_token:
                return newUser
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Github returned invalid result"
            )

    return githubUser


def getProjectGithubLink(
    db: DatabaseDependence,
    projectDetails : ProjectDependence,
    accessLevel: UserProjectAccessDependence,
):
    """Get GitHub repo link for project with required access control.\n
    Only Allows LEAD and CONTRIBUTOR to access

    Args:
        db: Injected Database
        projectDetails: Injected Project details from slug
        accessLevel: Access level of the user

    Returns:
        GithubRepo model containing the project's GitHub repo link details

    Raises:
        HTTPException HTTP_403_FORBIDDEN: If user is not LEAD or CONTRIBUTOR
        HTTPException HTTP_400_BAD_REQUEST: If the link does not exist
    """
    if accessLevel[1] not in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not have access to Project GitHub Link details"
        )

    repoLink = getRepoByProjectIdDb(db, projectDetails.project_id)
    if not repoLink:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project not linked with GitHub"
        )

    return repoLink


GithubRepoLinkDependence = Annotated[GithubRepo, Depends(getProjectGithubLink)]
"""Dependency to get current user's Github details stored in the database"""

def getProjectLeadGithubUser(
    db: DatabaseDependence,
    repoLink: GithubRepoLinkDependence
):
    if not repoLink.linked_by:
        raise HTTPException(
            status_code = status.HTTP_404_NOT_FOUND,
            detail = "Lead id not found. Reconnect repo"
        )

    try:
        leadGithubUser = getCurrentGithubUser(
            db,
            getUserById(db, repoLink.linked_by)
        )
    except HTTPException as e:
        if e.status_code==401:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project Lead Github details not found"
            )

        raise

    return leadGithubUser


GithubUserDependence = Annotated[GithubUser, Depends(getCurrentGithubUser)]
"""Dependency to get Github user details of Lead of a team"""

GithubProjectLeadDependence = Annotated[GithubUser, Depends(getProjectLeadGithubUser)]
"""Dependency to get project link with GitHub repo.\n
Only Allows LEAD and CONTRIBUTOR to access"""