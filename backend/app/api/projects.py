import re
import shutil

from fastapi import APIRouter, HTTPException, status, Body, Path, Query
from sqlalchemy.exc import IntegrityError
from typing_extensions import Literal

from app.api.dependencies import (
    DatabaseDependence,
)
from app.api.dependencymanagers.ProjectDependencies import (
    ProjectDependence,
    UserProjectAccessDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.api.dependencymanagers.GitDependencies import repoPath
from app.database.datamanagers.ProjectDBManager import (
    getProjectBySlug,
    getProjectById,
    getProjectIds, createProject, modifyProject, deleteProjectDb,
)
from app.database.datamanagers.TeamDBManager import (
    getTeamRole,
    getTeamBySlug,
    getTeamIdsUser,
)
from app.datamodels.project import *
from app.datamodels.team import TeamRole
from app.git_services.git_service import (
    initRepo,
    getBranches, getRepo,
)

# from app.services.git_service import get_tree_entries, init_bare_repo


router = APIRouter(prefix="/projects", tags=["projects"])

SlugPath = Annotated[str, Path(min_length=1, max_length=120, pattern=r"^[a-z0-9-]+$")]


def makeSlug(name: str) -> str:
    """Turn a project name into a URL-safe slug.

    Args:
        name: Project name, e.g. "My First App".

    Returns:
        Slug like "my-first-app".

    Raises:
        HTTPException: 422 if nothing usable is left (e.g. name is "...").
    """
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:100].strip("-")
    if not slug:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Project name must contain at least one letter or digit",
        )
    return slug


# Create
@router.post(
    "/createProject", response_model=ProjectRead, status_code=status.HTTP_201_CREATED
)
def createProjectEndpoint(
    payload: Annotated[ProjectCreate, Body()],
    db: DatabaseDependence,
    currentUser: CurrentActiveUserDependence):
    """Endpoint to create a project for a user or team

    Args:
        payload: Details of Project to be created
        db: Injected Database
        currentUser: Injected Current User

    Returns:
        ProjectRead model of created project if created successfully

    Raises:
        HTTPException HTTP_409_CONFLICT: If project with same slug already exists
        HTTPException HTTP_403_FORBIDDEN : If the user tries to create project for someone else
        HTTPException HTTP_403_FORBIDDEN : If the user tries to create a project for which he does not have access to
        HTTPException HTTP_500_INTERNAL_SERVER_ERROR : If the git bare repo could not be created
        HTTPException HTTP_409_CONFLICT : if the details of the project is non-unique and conflicts with some other
    """

    if getProjectBySlug(db, payload.slug) is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "A project with this slug already exists"
        )

    # Check if owner_user_id is defined then has to be current user
    if payload.owner_user_id and payload.owner_user_id!=currentUser.user_id:
        raise HTTPException(
            status_code= status.HTTP_403_FORBIDDEN,
            detail="User cannot create project for a different user"
        )
    # Check if owner_team_id is defined then the user has to be part of the team
    if payload.owner_team_id and not getTeamRole(db, payload.owner_team_id, currentUser.user_id) in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user cannot create project for team"
        )

    path = repoPath(payload.slug)
    try:
        initRepo(path, payload.default_branch)
    except Exception:
        shutil.rmtree(path, ignore_errors=True)
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not create the git repository"
        )

    try:
        return createProject(db, payload)
    except IntegrityError:  # someone took the slug between our check and save
        shutil.rmtree(path, ignore_errors=True)
        raise HTTPException(
            status.HTTP_409_CONFLICT, "A project with this name already exists"
        )
    except Exception:
        db.rollback()
        shutil.rmtree(path, ignore_errors=True)
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not save the project"
        )


# Get
@router.get("/{projectSlug}", response_model=ProjectRead)
def getProject(
    project:ProjectDependence,
    accessLevel:UserProjectAccessDependence):
    """Return a project you own, or any public project."""
    return project

@router.get("/", response_model=list[ProjectRead],
    status_code=200)
def getProjects(
    db:DatabaseDependence,
    currentUser : CurrentActiveUserDependence,
    private : Annotated[bool|None, Query] = None,
    role: Annotated[TeamRole|None, Query] = None,
    ownerType: Annotated[Literal["own", "team"]|None, Query(alias="owner-type")] = None,
    teamSlug: Annotated[str|None, Query(alias="team")] = None,
    limit: Annotated[int, Query()] = 10
):
    """Endpoint to get all projects of logged-in user
    Filter based on if project is private,
    role of user in it and the ownership type of project
    or get projects of a team user belongs to

    Args:
        limit: Number of Projects to return, default is set to 10
        db: Injected Database
        teamSlug: Filter based on a single team user belongs to
        currentUser: Injected logged-in user
        private: Filter if project is private or public
        role: Filter based on Role of user in a team if the project belongs to user
        ownerType: Filter based on ownership type such as owned by the user or team to which he belongs

    Returns:
        list[ProjectRead] model of projects applying given filters

    Raises:
        HTTPException HTTP_422_UNPROCESSABLE_CONTENT : if team role is DEFAULT
        HTTPException HTTP_403_FORBIDDEN : If user tries to access a teams project that he is not part of
        HTTPException HTTP_404_NOT_FOUND : if team with given teamSlug does not exist
    """

    if role == TeamRole.DEFAULT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid Team Role"
        )

    if teamSlug:
        # Verify user is part of team and that it exists
        team = getTeamBySlug(db, teamSlug)
        if not team:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team with given slug not found"
            )
        role = getTeamRole(db, team.team_id, currentUser.user_id)
        if not role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User does not have access to team"
            )

        projectIds = getProjectIds(db, limit, teamId=team.team_id, private=private)

        return [getProjectById(db, projectId) for projectId in projectIds]

    projectIds = []

    if (not ownerType) or (ownerType=="own"):
        projectIds = getProjectIds(
            db, limit, userId=currentUser.user_id,
            private=private
        )
    if (not ownerType) or (ownerType=="team"):
        teamIds = getTeamIdsUser(
            db, userId=currentUser.user_id,limit=limit, role=role
        )
        for teamId in teamIds:
            if len(projectIds) >= limit:
                break
            projectIds += getProjectIds(
                db, limit, teamId=teamId,
                private=private
            )

    # Make sure the size is as per the limit
    if len(projectIds)>limit:
        projectIds=projectIds[:limit]

    return [getProjectById(db, projectId) for projectId in projectIds]



# Patch
@router.patch("/{projectSlug}", response_model=ProjectRead)
def patchProject(
    projectSlug: SlugPath, 
    payload: ProjectUpdate, 
    db: DatabaseDependence,
    accessLevel:UserProjectAccessDependence
):
    """Update name, description and/or is_private (owner only).

    Args:
        projectSlug: Project slug of project to modify
        payload: Details to update of teh project
        db : Injected Database session
        accessLevel : Injected Tuple containing if current user has access and his role

    Returns:
        ProjectRead model of the updated project

    Raises:
        HTTPException HTTP_403_FORBIDDEN1: If user is not LEAD or contributor
        HTTPException HTTP_403_FORBIDDEN2: If visibility of project is being changed by user who is not a lead
        HTTPException HTTP_403_FORBIDDEN3: If ownership of project is being changed by user who is not a lead
        HTTPException HTTP_409_CONFLICT: If new details of project have conflict with existing project
        HTTPException HTTP_404_NOT_FOUND: If new default branch does not exist"""
    if accessLevel[1] not in [TeamRole.CONTRIBUTOR, TeamRole.LEAD]:
        raise HTTPException(
            status_code= status.HTTP_403_FORBIDDEN,
            detail="Current user cannot modify the project"
        )

    # Check for modifications that can be done only by lead
    if  accessLevel[1]!=TeamRole.LEAD:
        if payload.is_private is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Visibility of project can only be changed by Lead"
            )
        if payload.owner_team_id or payload.owner_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Ownership of project can only be changed by lead"
            )

    # If default branch is changed ensure it exists
    if payload.default_branch:
        with getRepo(repoPath(projectSlug)) as repo:
            branches = getBranches(repo)
            if not any(
                payload.default_branch==branch.branch_name for branch in branches
            ):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Branch to set new default to does not exist"
                )
    
    try:
        return modifyProject(db, projectSlug, payload)
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Could not update the project"
        )


# Delete
@router.delete("/{projectSlug}", status_code=status.HTTP_204_NO_CONTENT)
def deleteProjectEndpoint(
    projectSlug: SlugPath, 
    db: DatabaseDependence,
    accessLevel:UserProjectAccessDependence
    ):
    """Delete the project row, then its git repo (owner only).\n
    Can only be done by owner of the team lead.
    Deletes the project data in database and deletes the bare repo created for it

    Args:
        projectSlug : Slug of project to be deleted from url path
        db : Inejcted Database session
        accessLevel: Injected Tuple containing if current user has access and his role

    Raises:
        HTTPException HTTP_403_FORBIDDEN : If the current user is not lead of team
        HTTPException HTTP_500_INTERNAL_SERVER_ERROR : If project could not be deleted from database
    """
    if accessLevel[1] != TeamRole.LEAD:
        raise HTTPException(
            status_code= status.HTTP_403_FORBIDDEN,
            detail="Current user cannot delete the project"
        )

    path = repoPath(projectSlug)
    try:
        deleteProjectDb(db, projectSlug)
    except Exception:
        db.rollback()
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not delete the project"
        )
    shutil.rmtree(path, ignore_errors=True)
