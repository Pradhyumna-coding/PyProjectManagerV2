from typing import Annotated

from fastapi import APIRouter, Response, Path, Query

from app.api.dependencymanagers.GitDependencies import (
    RepositoryDependence,
    RepoTreeDependence,
)
from app.api.dependencymanagers.ProjectDependencies import ProjectDependence
from app.datamodels.git_models import (
    GitBranch
)
from app.git_services.git_service import (
    getFileBlob,
    getBranches,
    MAX_FILE_SIZE, getRepoTreeLayer,
)

router = APIRouter(prefix="/projects/{projectSlug}", tags=["projects_git"])

@router.get("/branches", response_model=list[GitBranch])
def getBranchesEndpoint(
    repo : RepositoryDependence,
    localOnly : Annotated[bool, Query(alias="local-only")] = False
    ):
    """Endpoint to get branches of a project

    Args:
        localOnly: Whether to return only local branches
        repo: Injected Repo from storage

    Returns:
        list[GitBranch] containing all branches in the repo of the project
    """
    return getBranches(repo, localOnly)

@router.get("/tree/file/{internalTreePath:path}")
def getFileBlobEndpoint(
    internalTreePath : Annotated[str, Path()],
    repo : RepositoryDependence,
    rootTree : RepoTreeDependence
    ):
    f"""Endpoint to get a file contents\n
    To mention the branch or particular commit use them as queries
    
    Args:
        rootTree: Injected root of tree of repo from given branch or commit
        internalTreePath: The filepath inside the repo tree
        repo: Injected Repo from storage
        
    Returns:
        Content of file in plain text format
        
    Raises:
        HTTPException HTTP_404_NOT_FOUND: If given path is not found on tree        
        HTTPException HTTP_400_BAD_REQUEST: If given path points to a folder instead of a file
        HTTPException HTTP_413_CONTENT_TOO_LARGE: If given file is larger than {MAX_FILE_SIZE // (1024 * 1024)} MB
        HTTPException HTTP_415_UNSUPPORTED_MEDIA_TYPE: If given file is non-textual
    """
    content = getFileBlob(
        repo,
        internalTreePath,
        rootTree
    )

    return Response(content=content, media_type="text/plain")

@router.get("/tree/{internalTreePath:path}")
def getTreeEndpoint(
    internalTreePath : Annotated[str, Path()],
    rootTree : RepoTreeDependence
):
    """Endpoint to get a layer of the tree inside given internalTreePath

    Args:
        rootTree: Injected root of tree of repo from given branch or commit
        internalTreePath: The folder path inside the repo tree. Must be a folder.

    Returns:
        GitTreeLayer containing entries of objects inside given folder

    Raises:
        HTTPException HTTPException : If given path is not found
        HTTPException HTTP_400_BAD_REQUEST : If given path is ot a file instead of folder
    """

    return getRepoTreeLayer(
        internalTreePath,
        rootTree
    )