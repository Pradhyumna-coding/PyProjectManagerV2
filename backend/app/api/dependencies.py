import uuid
from datetime import timedelta
from pathlib import Path as FilePath
from typing import Annotated

from fastapi import Depends, HTTPException, status, Path, Request, Query
from fastapi.security import OAuth2PasswordBearer, HTTPBasic
from jwt.exceptions import InvalidTokenError, ExpiredSignatureError
from pygit2 import Repository, GitError, Tree
from sqlalchemy.orm import Session

from app.core.config import BASE_PROJECTS_FOLDER
from app.core.security import decodeAccessToken, TokenData, verifyPassword
from app.core.util import nowUTC
from app.database.database import (
    getDb,
)
from app.database.datamanagers.GithubDBManager import (
    getGithubUser,
    updateConnectionStatus, updateTokens,
)
from app.database.datamanagers.TaskDBManager import getTaskById
from app.database.datamanagers.ProjectDBManager import getProjectBySlug
from app.database.datamanagers.TeamDBManager import getTeamRole, getTeamBySlug
from app.database.datamanagers.UserDBManager import (
    getUserById,
    getUserByName,
    getUserHashedPassword,
)
from app.datamodels.github_models import GithubConnectionStatus, GithubUser
from app.datamodels.project import ProjectRead
from app.datamodels.team import TeamRole, TeamInfo
from app.datamodels.user import User
from app.git_services.git_service import getRepo
from app.github_services.github_auth import refreshTokens

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/token")

DatabaseDependence = Annotated[Session, Depends(getDb)]
"""Dependency Injection for injecting the database into a function"""

##################################
# Users
##################################

def authenticateUser(db, username, password):
    """Authenticates user with username and password
    If the user is disabled or does not exist it returns False
    
    Args:
        username : username of the user
        password : password entered by the user
        db : Injected Database

    Returns:
        UserInternal of the user if user exists, is active and the password is correct else returns False
    
    """
    user = getUserByName(db, username)
    if user is None or user.disabled:
        verifyPassword(password,"") # Run password hashing even if it is wrong to prevent Timing Attacks
        return False
    
    hashedPassword = getUserHashedPassword(db, user.user_id)
    if not verifyPassword(password, hashedPassword):
        return False

    return user

def getCurrentUser(token:Annotated[str, Depends(oauth2_scheme)], 
                   db:DatabaseDependence):
    """Function to get the user who sent the request from JWT token
    
    Args:
        token : Token sent in the request header
        db : Injected Database

    Returns:
        User model of the user from database if they exist and the token is valid

    Raises:
        HTTPException : With 401 UNAUTHORIZED error 
            if token cannot be decoded, the user_id is invalid, user_id or the user does not exist.
        HTTPException : With 401 UNAUTHORIZED error - "Expired Token" if the token has expired.
    """
    credentialException = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credential",
        headers= {'WWW-Authenticate':"Bearer"}
    )


    try:
        data = decodeAccessToken(token)
        user_id =  data.get("sub") # sub stores the user_id, as per standard practice
        data.get("exp")

        if user_id is None:  # We do not need to check exp time as it is managed by jwt.decode()
            raise credentialException

        user_id = str(uuid.UUID(user_id))
        
        tokenData = TokenData(user_id=user_id)
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Expired Token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except (InvalidTokenError, ValueError): #If jwt is not able to decode token it will raise this error
        # We raise a more understandable error else it would just be a server error, it also makes sure our server does not crash
        raise credentialException 

    #Check user actually exists in our database
    user = getUserById(db, tokenData.user_id)

    if (user is None) or user.disabled:
        raise credentialException

    return user
CurrentUserDependence = Annotated[User, Depends(getCurrentUser)]
"""Dependency Injection for injection the User from OAuth2 token"""

def getCurrentActiveUser(user:CurrentUserDependence):
    """Function to get the user who sent the request from JWT token adn making sure he is active
    Uses getCurrentUser but just makes sure user is not disabled

    Args:
        user : User injected by getCurrentUser
    
    Returns:
        The same user if he is not disabled

    Raises:
        HTTPException : With 400 error code, if the user is disabled

    """
    if user.disabled:
        raise HTTPException(status_code=400, detail="Inactive User")
    return user
CurrentActiveUserDependence = Annotated[User,Depends(getCurrentActiveUser)]
"""Dependency Injection for injection the User from OAuth2 token only if he is active"""

##################################
# GitHub
##################################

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
    githubUser = getGithubUser(db, currentUser.user_id)
    if (not githubUser or
            githubUser.status in [GithubConnectionStatus.RECONNECT, GithubConnectionStatus.REVOKED]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current User's GitHub is Not linked"
        )

    # Check for expiry of user access tokens
    currentTime = nowUTC()
    if githubUser.user_access_token_expiry-timedelta(minutes=5) > currentTime: # user token expired
        if githubUser.refresh_token_expiry > currentTime: # refresh token has also expired needs re-login
            updateConnectionStatus(
                db,
                GithubConnectionStatus.RECONNECT,
                githubUser.connection_id
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Current User's GitHub is Not linked"
            )
        if githubUser.refresh_token_expiry-timedelta(hours=1) > currentTime: # refresh token will soon expire
            try:
                res = refreshTokens(githubUser.refresh_token)
                updateTokens(db, res, githubUser.connection_id)
                return getGithubUser(db, currentUser.user_id)

            except: # We could have old tokens if too many requests were sent simultaneously
                newUser = getGithubUser(db, currentUser.user_id)
                if newUser.refresh_token!=githubUser.refresh_token:
                    return newUser
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Github returned invalid result"
                )

    return githubUser
GithubUserDependence = Annotated[GithubUser, Depends(getCurrentGithubUser)]
"""Dependency to get current user's Github details stored in the database"""

##################################
# Teams
##################################
def getTeamDep(
    db:DatabaseDependence,
    teamSlug:Annotated[str, Path()]
    ):

    team = getTeamBySlug(db, teamSlug)
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team does not exists"
        )

    return team
TeamDependence = Annotated[TeamInfo, Depends(getTeamDep)]

def checkTeamAccess(
    db:DatabaseDependence,
    user:CurrentActiveUserDependence,
    team : TeamDependence):

    role = getTeamRole(db, team.team_id, user.user_id)

    if role not in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user is not lead or contributor"
        )

    return user
TeamAccessDependence = Annotated[User, Depends(checkTeamAccess)]

def checkTeamLead(
    db:DatabaseDependence,
    user:CurrentActiveUserDependence,
    team : TeamDependence):

    role = getTeamRole(db, team.team_id, user.user_id)

    if role != TeamRole.LEAD:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user is not team lead"
        )

    return user
TeamLeadDependence = Annotated[User, Depends(checkTeamLead)]


##################################
# Projects
##################################
def getProjectDep(db:DatabaseDependence,projectSlug:Annotated[str, Path()]):
    """Function to inject the project from project slug in url path
    
    Args:
        db: Injected Database Session
        projectSlug : Project slug of project to search for
        
    Returns:
        ProjectRead model of the project in the database
        
    Raises:
        HTTPException : With 404 Not found error if the project does not exist
    """


    project = getProjectBySlug(db, projectSlug)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    return project
ProjectDependence = Annotated[ProjectRead, Depends(getProjectDep)]
"""Dependency Injection for injecting the project from project slug in url"""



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
CurrentGitUserDependence = Annotated[User, Depends(getGitUser)]
"""Dependency Injection for Injecting user from Git header"""

def getUserProjectAccess(db:Session, project:ProjectRead, userId:str):
    """Function to get a user's level of access to a project. \n
    Returns a tuple containing if the user has access and the access level. \n
    NOTE: It does not check if the project is private or public which must be done separately. \n
    If the project is owned by the user returns (True, `TeamRole.LEAD`).
    If the project is owned by a team returns the access and team role of the user.
    
    Args:
        db : Database session
        project : The project of which access has to be accessed
        userId : User id of the user 

    Returns:
        Tuple (hasAccess, teamRole)\n
        If the user does not have access gives (False, `TeamRole.DEFAULT`).
    """

    if project.owner_user_id:
        if project.owner_user_id==userId:
            return (True, TeamRole.LEAD)
        else:
            return (False, TeamRole.DEFAULT)

    userRole = getTeamRole(db, project.owner_team_id, userId)
    if not userRole:
        return (False, TeamRole.DEFAULT)
    else:
        return (True, userRole)


def checkProjectAccessDep(
    db:DatabaseDependence, 
    project:ProjectDependence, 
    currentUser:CurrentActiveUserDependence):
    hasAccess, userRole = getUserProjectAccess(db, project, currentUser.user_id)
    
    if (project.is_private) and (not hasAccess):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current User cannot access the project"
        )

    return (hasAccess, userRole)
UserProjectAccessDependence = Annotated[tuple[bool, TeamRole], Depends(checkProjectAccessDep)]


##################################
# Tasks
##################################
def checkTaskAccessDependence(
    db:Session,
    accessLevel:tuple[bool, TeamRole],
    taskId: str|None = None,
    currentUser: User|None = None,
    project: ProjectRead|None = None,
    assigned_to: str|None = None):
    """Function to check if user has creation and editing permission for a task

    Args:
        taskId: Check if task with given task id exists
        assigned_to: User to check role is assigned can be None
        db: Injected Database Session
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        currentUser: Injected Current user from token

    Raises:
        HTTPException HTTP_403_FORBIDDEN1: If current user is not lead or contributor
        HTTPException HTTP_403_FORBIDDEN2: If assigned to is given and assigned user is not part of project
        HTTPException HTTP_404_NOT_FOUND: If task is given and such a task does not exist
    """
    if accessLevel[1] not in (TeamRole.LEAD, TeamRole.CONTRIBUTOR):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user cannot modify tasks in this project",
        )

    if taskId and not getTaskById(db, taskId):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task does not exist"
        )

    # Check if assigned to exists and is part of team if it is a team
    if assigned_to:
        if project is None or currentUser is None:
            raise ValueError()

        if project.owner_user_id and assigned_to != currentUser.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Assigned user not part of project"
            )

        if project.owner_team_id and getTeamRole(
                db,
                project.owner_team_id, currentUser.user_id
        ) not in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Assigned user not part of project"
            )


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
        yield repo
RepositoryDependence = Annotated[Repository, Depends(getRepoFromSlug)]
"""Returns git repo in storage/projects of project from project slug"""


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
RepoTreeDependence = Annotated[Tree, Depends(getRepoTree)]
"""Returns root tree of repo with given branch or commit"""