from fastapi import APIRouter, Body, HTTPException, Path, Query
from sqlalchemy.exc import IntegrityError
from starlette import status

from app.api.dependencies import *
from app.api.dependencymanagers.GitDependencies import repoPath, RepositoryDependence
from app.api.dependencymanagers.GithubDependencies import (
    GithubUserDependence,
    GithubProjectLeadDependence, GithubRepoLinkDependence,
)
from app.api.dependencymanagers.ProjectDependencies import (
    ProjectDependence,
    UserProjectAccessDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.api.projects import makeSlug, createProjectEndpoint, deleteProjectEndpoint
from app.core.security import createUUID
from app.core.util import nowUTC
from app.database.datamanagers.GithubDBManager import (
    getRepoByGithubIdDb,
    addRepoLinkDb,
    getRepoByProjectIdDb, updateRepoSyncStatus, removeRepoLinkDb,
)
from app.database.datamanagers.ProjectDBManager import deleteProjectDb
from app.datamodels.github_models import (
    GithubRepo,
    GithubSyncStatus, GithubRepoAdd, GithubRepoSafe, GithubUser,
)
from app.datamodels.project import ProjectCreate, ProjectRead
from app.datamodels.team import TeamRole
from app.git_services.git_service import getBranchHeadCommit, getRepo
from app.github_services.github_repo_manager import (
    getGithubRepoById,
    createGithubRepo,
)
from app.github_services.github_syncer import (
    createPygitCallback,
    createGithubRemote,
    calcDiff,
    GITHUB_REMOTE,
    DEFAULT_REF,
    REMOTE_TRACKING_REF,
    fetchGithub,
    pushGithub,
)

router = APIRouter(tags=["github"])

@router.get("/projects/{projectSlug}/github", response_model=GithubRepoSafe,
    response_model_exclude={"installation_id"})
def getProjectLinkEndpoint(
    repoLink: GithubRepoLinkDependence
):
    return repoLink


# Linking project and repo

def verifyProjectCreation(
    db:Session,
    repoId:int,
    githubUser: GithubUser

):
    existingRepo = getRepoByGithubIdDb(db, repoId)
    if existingRepo:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Github Repo already linked"
        )

    # First get metadata of the repoId and make sure user has access
    try:
        res = getGithubRepoById(githubUser.user_access_token, repoId)
    except:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="User does not have access"
        )

    return res


@router.post("/github/repos/{repoId}/clone", status_code=status.HTTP_201_CREATED,
    response_model=ProjectRead, )
def cloneGithubRepo(
    db: DatabaseDependence,
    repoId: Annotated[int, Path()],
    githubUser:GithubUserDependence,
    currentUser:CurrentActiveUserDependence,
):
    """Endpoint to clone a GitHub and add as a project in this app.\n
    To make this belong to a team the user needs to transfer it separately

    Args:
        db: Injected Database Session
        repoId: repo id of the repo in GitHub
        githubUser: Injected current user's GitHub details
        currentUser: Injected Current User

    Returns:
        ProjectRead model containing details of cloned repo if successful

    Raises:
        HTTPException HTTP_409_CONFLICT: If the repo link already exists
        HTTPException HTTP_502_BAD_GATEWAY: If user does not have access to the repo or GitHub gave an invalid request
        HTTPException HTTP_409_CONFLICT2: If a project with same slug already exists
        HTTPException HTTP_500_INTERNAL_SERVER_ERROR: If there was any unknown error during creation
    """
    res = verifyProjectCreation(db, repoId, githubUser)

    # TODO: Allow cloning of public repos that do not belong to user. Must be done in frontend

    # Create project in database
    payload=ProjectCreate(
        project_name=res["name"],
        description=res.get("description") or "Cloned from GitHub",
        is_private=res["private"],
        default_branch=res["default_branch"],
        owner_user_id=currentUser.user_id,
        slug=makeSlug(res["name"])
    )
    projectDetails = createProjectEndpoint(payload, db, currentUser)

    with getRepo(repoPath(projectDetails.slug)) as repo:
        try:
            githubRemote = createGithubRemote(repo, res, projectDetails)
            githubRemote.fetch(callbacks=createPygitCallback(githubUser.user_access_token))

            # Add local default_branch
            repo.references.create(
                f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}",
                repo.references[f"{REMOTE_TRACKING_REF.format(remote_default_branch = res["default_branch"])}"].target
            )
            repo.set_head(f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}")

            commitSha = str(getBranchHeadCommit(repo, f"{GITHUB_REMOTE}/{res['default_branch']}").id)
        except:
            deleteProjectDb(db, projectDetails.slug)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="GitHub repository could not be cloned"
            )

    # Create a link to the project
    try:
        currentTime = nowUTC()
        addRepoLinkDb(
            db,
            GithubRepo(
                link_id = createUUID(),
                project_id = projectDetails.project_id,
                linked_by = currentUser.user_id,
                github_repo_id = res["id"],
                github_repo_name = res["full_name"],
                default_branch = projectDetails.default_branch,
                is_private_github = projectDetails.is_private,
                sync_status = GithubSyncStatus.UP_TO_DATE,
                github_ahead_count = 0 ,
                github_behind_count = 0,
                last_synced_commit = commitSha,
                last_synced_at = currentTime,
                created_at = currentTime,
                updated_at = currentTime,
            )
        )
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "A project with this link already exists"
        )
    except Exception:
        deleteProjectEndpoint(
            projectDetails.slug,
            db,
            (True, TeamRole.LEAD)
        )
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not create the project"
        )


    return projectDetails

@router.post("/projects/{projectSlug}/github/link", response_model=GithubRepoSafe,
    response_model_exclude={"installation_id"})
def linkGithubRepoEndpoint(
    db:DatabaseDependence,
    currentUser: CurrentActiveUserDependence,
    githubUser : GithubUserDependence,
    projectDetails: ProjectDependence,
    repoAddDetails: Annotated[GithubRepoAdd, Body()],
    accessLevel: UserProjectAccessDependence,
    repo: RepositoryDependence
):
    """Endpoint to link an existing Project in this app to a repo in GitHub.\n
    If the project is owned by a team, only Team LEAD can make the link.
    However, the syncing can be done by both LEAD and CONTRIBUTOR

    Args:
        repo: Injected Repository
        db: Injected Database
        currentUser: Injected Current User
        githubUser: Injected GitHub User
        projectDetails: Injected details of project from slug
        repoAddDetails: The body of request containing
        accessLevel:

    Returns:
        GithubRepo model containing the details of the link
    """
    if accessLevel[1] not in [TeamRole.LEAD]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Team lead can link a GitHub Project"
        )
    repoId = repoAddDetails.github_repo_id

    res = verifyProjectCreation(db, repoId, githubUser)

    try:
        githubRemote = createGithubRemote(repo, res, projectDetails)
        githubRemote.fetch(callbacks=createPygitCallback(githubUser.user_access_token))

        commitSha = str(getBranchHeadCommit(repo, f"{GITHUB_REMOTE}/{res['default_branch']}").id)
        github_ahead, github_behind = calcDiff(repo, projectDetails.default_branch,
            res["default_branch"])
    except:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not connect to GitHub"
        )

    # Create a link to the project
    try:
        currentTime = nowUTC()
        repoLink = addRepoLinkDb(
            db,
            GithubRepo(
                link_id = repoAddDetails.link_id,
                project_id = projectDetails.project_id,
                linked_by = currentUser.user_id,
                github_repo_id = res["id"],
                github_repo_name = res["full_name"],
                default_branch = res["default_branch"],
                is_private_github = res["private"],
                sync_status = GithubSyncStatus.UP_TO_DATE if github_ahead==github_behind==0 else GithubSyncStatus.RESYNC,
                github_ahead_count = github_ahead,
                github_behind_count = github_behind,
                last_synced_commit = commitSha,
                last_synced_at = currentTime,
                created_at = currentTime,
                updated_at = currentTime,
            )
        )
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "A project with this link already exists"
        )
    except Exception:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not create the project"
        )

    return repoLink

@router.post("/projects/{projectSlug}/github/upload", response_model=GithubRepoSafe,
    response_model_exclude = {"installation_id"}
)
def uploadProjectToGithub(
    db:DatabaseDependence,
    currentUser: CurrentActiveUserDependence,
    githubUser : GithubUserDependence,
    projectDetails: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    repo: RepositoryDependence,
    private : Annotated[bool, Query()] = True,
):
    if accessLevel[1] not in [TeamRole.LEAD]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Team lead can link a GitHub Project"
        )

    existingLink = getRepoByProjectIdDb(db, projectDetails.project_id)
    if existingLink:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Github Repo already linked"
        )

    # First get metadata of the repoId and make sure user has access
    try:
        res = createGithubRepo(githubUser.user_access_token, projectDetails, private)
    except:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="User does not have access"
        )

    try:
        githubRemote = createGithubRemote(repo, res, projectDetails)
        pushGithub(
            repo, githubUser, projectDetails, res["default_branch"]
        )

        commitSha = str(getBranchHeadCommit(repo, f"{GITHUB_REMOTE}/{res['default_branch']}").id)
    except:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not connect to GitHub"
        )

    # Create a link to the project
    try:
        currentTime = nowUTC()
        repoLink = addRepoLinkDb(
            db,
            GithubRepo(
                link_id = createUUID(),
                project_id = projectDetails.project_id,
                linked_by = currentUser.user_id,
                github_repo_id = res["id"],
                github_repo_name = res["full_name"],
                default_branch = res["default_branch"],
                is_private_github = res["private"],
                sync_status = GithubSyncStatus.UP_TO_DATE,
                github_ahead_count = 0,
                github_behind_count = 0,
                last_synced_commit = commitSha,
                last_synced_at = currentTime,
                created_at = currentTime,
                updated_at = currentTime,
            )
        )
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "A project with this link already exists"
        )
    except Exception:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not create the project"
        )

    return repoLink



# Sync project and repo

@router.post("/projects/{projectSlug}/github/fetch", response_model=GithubRepoSafe)
def fetchGithubRepoEndpoint(
    db:DatabaseDependence,
    repoLink: GithubRepoLinkDependence,
    projectDetails: ProjectDependence,
    githubUser: GithubProjectLeadDependence,
    repo: RepositoryDependence
):
    """Endpoint to make the app fetch from GitHub and update the details

    Args:
        db: Injected Database
        repoLink: The repo link data from database
        projectDetails: Project details in the database
        githubUser: Injected GitHub user details
        repo: Injected Repository in storage

    Returns:
        GithubRepoPy model of the updated repoLink

    Raises:
        HTTPException HTTP_500_INTERNAL_SERVER_ERROR: If database update was unsuccessful
    """

    github_ahead, github_behind = fetchGithub(
        repo, githubUser, projectDetails, repoLink
    )

    try:
        return updateRepoSyncStatus(
            db,
            repoLink.link_id,
            github_ahead=github_ahead,
            github_behind=github_behind
        )
    except:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update details"
        )

@router.post("/projects/{projectSlug}/github/sync", response_model=GithubRepoSafe)
def syncGithubRepoEndpoint(
    db: DatabaseDependence,
    repoLink: GithubRepoLinkDependence,
    projectDetails: ProjectDependence,
    githubUser: GithubProjectLeadDependence,
    repo: RepositoryDependence
):
    """Endpoint to make the app sync with GitHub and update the details.\n
    If either is ahead or behind then makes the required changes then updates as required.\n
    if the branches have diverged then only updates the difference but not the code.

    Args:
        db: Injected Database
        repoLink: The repo link data from database
        projectDetails: Project details in the database
        githubUser: Injected GitHub user details
        repo: Injected Repository in storage

    Returns:
        GithubRepoPy model of the updated repoLink

    Raises:
        HTTPException HTTP_500_INTERNAL_SERVER_ERROR: If database update was unsuccessful
    """
    # TODO: Manage multiple requests coming at once

    github_ahead, github_behind = fetchGithub(
        repo, githubUser, projectDetails, repoLink
    )

    if github_ahead>0 and github_behind>0:
        commitSha = None
    elif github_ahead>0 or github_behind>0:
        if github_behind>0:
            pushGithub(
                repo, githubUser, projectDetails, repoLink.default_branch
            )
        else:
            repo.references[f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}"].set_target(
                repo.references[f"{REMOTE_TRACKING_REF.format(remote_default_branch = repoLink.default_branch)}"].target
            )
            repo.set_head(DEFAULT_REF.format(default_branch = projectDetails.default_branch))

        github_ahead=0
        github_behind=0
        commitSha = str(getBranchHeadCommit(repo, f"{GITHUB_REMOTE}/{repoLink.default_branch}").id)
    else:
        commitSha = None


    try:
        return updateRepoSyncStatus(
            db,
            repoLink.link_id,
            github_ahead=github_ahead,
            github_behind=github_behind,
            commitSha=commitSha
        )
    except:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update details"
        )


# Unlink
@router.delete("/projects/{projectSlug}/github",
    status_code=status.HTTP_204_NO_CONTENT)
def unlinkRepoEndpoint(
    db: DatabaseDependence,
    repoLink: GithubRepoLinkDependence,
    accessLevel: UserProjectAccessDependence,
    repo: RepositoryDependence
):
    if accessLevel[1] != TeamRole.LEAD:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Team lead can unlink a GitHub Project"
        )

    repo.remotes.delete(GITHUB_REMOTE)
    removeRepoLinkDb(db, repoLink.link_id)
