import re
import shutil

from fastapi import APIRouter, HTTPException, Path, status, Body
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import (
    CurrentActiveUserDependence,
    DatabaseDependence,
    UserProjectAccessDependence,
    ProjectDependence,
    repoPath,
)
from app.database.database import (
    createProject,
    deleteProjectDb,
    getProjectBySlug,
    modifyProject,
    getTeamRole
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
        HTTPException HTTP_409_CONFLICT : If the project sluf is createproject since that url is reserved for creating project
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

    # Project slug same name as createProject cannot be accessed so ensure it is not added
    if payload.slug == "createproject":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Project with slug createproject cannot be created"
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


@router.get("/{projectSlug}", response_model=ProjectRead)
def getProject(
    project:ProjectDependence,
    accessLevel:UserProjectAccessDependence):
    """Return a project you own, or any public project."""
    #TODO: Make this more general for query to get projects of a team or a user
    return project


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
