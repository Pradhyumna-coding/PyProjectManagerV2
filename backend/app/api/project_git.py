from typing import Annotated

from fastapi import APIRouter, Response, Path, Query

from app.api.dependencies import (
    ProjectDependence,
    RepositoryDependence,
)
from app.datamodels.git_models import (
    GitBranch
)
from app.git_services.git_service import (
    getFileBlob,
    getBranches,
    MAX_FILE_SIZE
)

router = APIRouter(prefix="/projects/{projectSlug}", tags=["projects_git"])

@router.get("/branches", response_model=list[GitBranch])
def getBranchesEndpoint(
    repo : RepositoryDependence
    ):
    """Endpoint to get branches of a project

    Args:
        repo: Injected Repo from storage

    Returns:
        list[GitBranch] containing all branches in the repo of the project
    """
    return getBranches(repo)

@router.get("/tree/{internalTreePath:path}")
def getFileBlobEndpoint(
    project:ProjectDependence,
    internalTreePath : Annotated[str, Path()],
    repo : RepositoryDependence,
    branch : Annotated[str|None , Query()] = None,
    commit : Annotated[str|None, Query()] = None,
    ):
    f"""Endpoint to get a file contents\n
    To mention the branch or particular commit use them as queries
    
    Args:
        project: Injected project from projectSlug
        internalTreePath: The filepath inside the repo tree
        repo: Injected Repo from storage
        branch: Optional branch to use, takes default_branch if nothing given
        commit: Optional commit to use, takes HEAD position if nothing given

    Returns:
        Content of file in plain text format
        
    Raises:
        HTTPException HTTP_404_NOT_FOUND1: If repo is empty
        HTTPException HTTP_404_NOT_FOUND2: If given branch or commit could not be found
        HTTPException HTTP_404_NOT_FOUND2: If given path is not found on tree        
        HTTPException HTTP_400_BAD_REQUEST: If given path points to a folder instead of a file
        HTTPException HTTP_413_CONTENT_TOO_LARGE: If given file is larger than {MAX_FILE_SIZE // (1024 * 1024)} MB
        HTTPException HTTP_415_UNSUPPORTED_MEDIA_TYPE: If given file is non-textual
    """
    content = getFileBlob(
        repo,
        internalTreePath,
        branch if branch else project.default_branch,
        commit
    )

    return Response(content=content, media_type="text/plain")