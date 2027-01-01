from typing import Annotated

from fastapi import APIRouter, Response, Path, Query, HTTPException
from pygit2 import GitError
from starlette import status

from app.api.dependencymanagers.GitDependencies import (
    RepositoryDependence,
    RepoTreeDependence,
)
from app.api.dependencymanagers.ProjectDependencies import ProjectDependence
from app.datamodels.git_models import (
    GitBranch, GitCommit,
)
from app.git_services.git_service import (
    getFileBlob,
    getBranches,
    MAX_FILE_SIZE, getRepoTreeLayer, getCommitChain, getBranchHeadCommit, getCommitById,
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


@router.get("/branches/{branch:path}/head", response_model=GitCommit)
def getBranchHeadEndpoint(
    repo: RepositoryDependence,
    branch: Annotated[str, Path()]
):
    """Get the head commit of a branch in repo

    Args:
        repo: Injected Repository
        branch: Branch to get head of

    Returns:
        GitCommit model of head commit of given branch

    Raises:
        HTTPException: HTTP_404_NOT_FOUND If repo is empty or branch is not found
    """

    try:
        return getBranchHeadCommit(repo, branch)
    except GitError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Branch or Commit not found"
        )


@router.get("/commits/graph", response_model=dict[str, GitCommit])
def getCommitGraphEndpoint(
    repo: RepositoryDependence,
    project: ProjectDependence,
    initialCommitSha: Annotated[str|None, Query(alias="commit")]  = None,
    depth: Annotated[int, Query(ge=1,le=20)] = 10,
):
    """Endpoint to get commits to form a commit graph.\n
    Returns a dict containing current id with their GitCommit
    so a graph can be created using the parent ids

    Args:
        repo: Injected Repository
        project: Project details to gte default branch if initial commit not given
        initialCommitSha: Optional commit sha of commit to start from
        depth: The depth required to go through the commit history

    Returns:
        dict[str, GitCommit] which is GitCommit.id: GitCommit

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If Initial commit is not found
    """


    try:
        if not initialCommitSha:
            initialCommitSha = getBranchHeadCommit(repo, project.default_branch).id
            
        return getCommitChain(
            repo,
            initialCommitSha,
            depth
        )
    except GitError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Initial commit not found"
        )

@router.get("/commits/{commitSha}", response_model=GitCommit)
def getCommitInfo(
    repo: RepositoryDependence,
    commitSha: Annotated[str, Path()]
):
    """Get info about a commit from its sha

    Args:
        repo: Injected Repository
        commitSha: The commit sha of commit to get info of

    Returns:
        GitCommit model of the commit

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If commit is not found

    """
    try:
        return getCommitById(repo, commitSha)
    except GitError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Commit not found"
        )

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