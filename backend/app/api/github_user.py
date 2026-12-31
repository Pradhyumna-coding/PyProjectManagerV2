from datetime import timedelta

from starlette import status

from app.api.dependencymanagers.GithubDependencies import GithubUserDependence
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.core.config import FRONTEND_BASE_URL
from fastapi.responses import RedirectResponse
from fastapi import APIRouter, Response, Cookie, Query, HTTPException, Path
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import *
from app.core.config import GITHUB_APP_LINK
from app.core.security import createAccessToken, decodeAccessToken
from app.database.datamanagers.GithubDBManager import (
    addGithubUserConnection,
    syncReposMetadata,
    deleteGithubUser, getRepoByGithubIdDb, syncRepoMetadata,
)
from app.datamodels.github_models import GithubRepoLinkless, GithubUser
from app.github_services.github_auth import (
    getTokensFromCode,
    getGithubUserDetails,
    disconnectGithubUser,
)
from app.github_services.github_repo_manager import getGithubRepos, getGithubRepoById

router = APIRouter(tags=["github"])

@router.get("/github/connect",)
def connectGithub(
    currentUser : CurrentActiveUserDependence,
    response:Response
):
    """Endpoint to start GitHub OAuth login\n
    Contains GitHub app link and state that is added as query parameter contain the user id of current user,
    and purpose to make sure normal JWT login token is not used to fake.

    Args:
        response: The response to be sent to add the state cookie
        currentUser : The user who sent the request

    Returns:
        A dictionary which is converted to JSON which contains
        github_app : The link the frontend has to redirect the useer to
        state : A JWT token for backend to verify the user later when GitHub authorizes the user and redirects.
        Frontend adds this as a query parameter while redirecting for GitHub to pass this while calling callback URL
    """
    # TODO : Change this to more robust using Redis in next version
    response.set_cookie(
        key="github_oauth_state",
        value=createAccessToken(
            {
                "sub" : currentUser.user_id,
                "purpose" : "github_oauth"
            },
            expires_delta=timedelta(minutes=10)
            # User has 5 minutes to install and authorize else the jwt will be invalidated
        ),
        httponly=True,
        samesite="lax", # So that cookie is used even when redirected to frontend
        path="/",
        max_age=600, # Expire in 10 minutes like the JWT token,
        secure=False, # Since localhost is http, change to https later
    )

    return {
        "github_app" : GITHUB_APP_LINK,
    }

@router.get("/github/callback", status_code=status.HTTP_201_CREATED)
def githubCallback(
    db : DatabaseDependence,
    code:Annotated[str, Query()],
    state:Annotated[str|None, Cookie(alias="github_oauth_state")] = None,
    installation_id:Annotated[int|None, Query()] = None,
):
    """Endpoint GitHub calls after user authorizes and installs the app.\n
    This endpoint is specifically added in GitHub while creating app so change it as per requirement.\n
    The code given by GitHub for backend is used to get user access token and refresh token
    which are not given directly as it should not be leaked in frontend and the transaction should be purely backend.

    Args:
        db: Injected Database session
        code: The code given by GitHub to get user access token and refresh token
        installation_id: The installation id for the user which must be stored in database
        state : The state we passed to GitHub which is returned to verify and identify the user

    Raises:
        HTTPException HTTP_400_BAD_REQUEST: If the installation id is not found which is means the user has not authorized and only installed-check
        HTTPException HTTP_422_UNPROCESSABLE_CONTENT : If the state token is invalid
        HTTPException HTTP_502_BAD_GATEWAY : If access tokens or user data cannot be found
        HTTPException HTTP_400_BAD_REQUEST : If database error occurred
    """
    try:
        if not installation_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Installation ID not found"
            )
        if not state:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Start linking from PyProjectManager not GitHub"
            )

        try:
            state_dict = decodeAccessToken(state)
            user_id = state_dict["sub"]
            if state_dict["purpose"]!="github_oauth":
                raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Invalid state found"
            )

        except:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Invalid state found"
            )

        try:
            res = getTokensFromCode(code)
            userData = getGithubUserDetails(res["access_token"])
        except:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="code is invalid"
            )

        try:
            addGithubUserConnection(
                db=db,
                res=res,
                userId=user_id,
                installation_id=installation_id,
                userData=userData
            )
        except IntegrityError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Database error"
            )
    except HTTPException as e:
        return RedirectResponse(url=f"{FRONTEND_BASE_URL}/settings?tab=integrations&github=error&reason={e.detail}")

    return RedirectResponse(url=f"{FRONTEND_BASE_URL}/settings?tab=integrations&github=connected")


@router.get("/github/me", response_model=GithubUser,
    response_model_exclude={"user_access_token", "user_access_token_expiry", "refresh_token", "refresh_token_expiry"})
def getGithubUser(
    githubUser: GithubUserDependence
):
    return githubUser

@router.delete("/github/disconnect", status_code=status.HTTP_204_NO_CONTENT)
def disconnectGithubUserEndpoint(
    db: DatabaseDependence,
    githubUser: GithubUserDependence
):
    """Endpoint to remove the connection of user with GitHub

    Args:
        db: Injected Database Session
        githubUser: Injected GitHub details of current user

    Raises:
        HTTPException HTTP_502_BAD_GATEWAY: If GitHub sent an invalid response
    """

    try:
        disconnectGithubUser(githubUser)
    except: #TODO: Manage user revoking from github
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Github sent invalid request"
        )

    deleteGithubUser(db, githubUser.connection_id)



@router.get("/github/repos", response_model=list[GithubRepoLinkless],
    response_model_exclude = {"installation_id"})
def getGithubUserRepos(
    db:DatabaseDependence,
    githubUser: GithubUserDependence,
    linkedOnly : Annotated[bool, Query(alias="linked-only")] = False,
    private: Annotated[bool|None, Query(alias="private")] = None,
):
    """Endpoint to get all GitHub repos of current user.\n
    Returns repos that are linked and unlinked, use filters to get only linked.\n
    If private is None all repos are returned, if True only private repos are returned while False returns only public repos

    Args:
        private: Filter repos based on visibility
        linkedOnly: Filter to return only repos that have been linked
        db: Injected Database session
        githubUser: Injected GitHub details of current user

    Returns:
        list[GithubRepoLinkless] model applying given filters"""

    repoJsonList = getGithubRepos(
        githubUser.user_access_token,
        private,
    )
    allRepos = syncReposMetadata(db, repoJsonList, linkedOnly)

    return allRepos

@router.get("/github/repos/{repoId}", response_model=GithubRepoLinkless,
    response_model_exclude = {"installation_id"}
)
def getGithubRepo(
    db:DatabaseDependence,
    repoId:Annotated[int, Path()],
    githubUser:GithubUserDependence
):
    """Endpoint to get details about a repo by its repoId.\n
    The githubUser must have access to the repo
    Automatically syncs the data with database if it is linked

    Args:
        db: Injected Database Session
        repoId: repo id of the repo in GitHub
        githubUser: Injected current user's GitHub details

    Returns:
        GithubRepoLinkless model containing the metadata details of the repo
    """
    try:
        res = getGithubRepoById(githubUser.user_access_token, repoId)
    except:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="User does not have access"
        )

    existingRepo = getRepoByGithubIdDb(db, repoId)
    if not existingRepo:
        return GithubRepoLinkless(
            github_repo_id=repoId,
            github_repo_name=res["full_name"],
            is_private_github=res["private"],
            default_branch=res["default_branch"]
        )
    return GithubRepoLinkless.model_validate(
        syncRepoMetadata(db, existingRepo, res)
    )