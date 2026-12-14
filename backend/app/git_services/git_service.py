import pygit2
from pygit2 import Repository, GitError, Blob
from pathlib import Path
from fastapi.exceptions import HTTPException
from fastapi import status
from contextlib import contextmanager

from app.datamodels.git_models import (
    GitBranch
)

MAX_FILE_SIZE = 1 * 1024 * 1024  # 1 MB file limit while returning file blob

@contextmanager
def getRepo(path:Path):
    """Function to get bare repo from path.\n
    This is a context manager function so use `with` keyword so that it is closed as required

    Args:
        path: Path in server where the git repo is placed

    Yields:
        Repository model of repo at given path"""
    repo = Repository(str(path))
    try:
        yield repo
    finally:
        repo.free()

def initRepo(path:Path, initialBranch="main"):
    """Initializes a repo at given path with given branch
    
    Args:
        path : server path where the bare repo should be initialized
        initialBranch : branch at which repo should be initialized and HEAD should be set
    
    Returns:
        Repository object containing all info about the bare repo
    """
    repo =  pygit2.init_repository(
        path, 
        bare=True, 
        initial_head=f"refs/heads/{initialBranch}"
        )
    repo.set_head(f"refs/heads/{initialBranch}")

def getBranches(repo:Repository):
    """Returns a list of branches in repo
    
    Args:
        repo: Repository of which branches should be returned
        
    Returns:
        list[GitBranch] containing name of all branches
    """
    return [GitBranch(branch_name=branch) for branch in list(repo.branches)]

def getFileBlob(
    repo:Repository,
    internalTreePath:str,
    branch : str,
    commitSha : str|None = None
    ):
    f"""Get file contents of file at given internal path in repo
    
    Args:
        repo: Repository of project
        internalTreePath: Internal path in tree
        branch: Branch on which we need to search
        commitSha: SHA Commit of commit on which we search ahs to be done, can be None in which case HEAD is taken

    Returns:
        str containing the file contents
        
    Raises:
        HTTPException HTTP_404_NOT_FOUND1: If repo is empty
        HTTPException HTTP_404_NOT_FOUND2: If given branch or commit could not be found
        HTTPException HTTP_404_NOT_FOUND2: If given path is not found on tree        
        HTTPException HTTP_400_BAD_REQUEST: If given path points to a folder instead of a file
        HTTPException HTTP_413_CONTENT_TOO_LARGE: If given file is larger than {MAX_FILE_SIZE // (1024 * 1024)} MB
        HTTPException HTTP_415_UNSUPPORTED_MEDIA_TYPE: If given file is non-textual
    """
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

    root_tree = commit.tree
    try:
        entry = root_tree[internalTreePath.strip("/")]
    except:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File path not found"
        )

    if entry.type_str == "tree":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Given path is to a folder not file"
        )
    
    blob:Blob = repo[entry.id]
    if blob.size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File size above max limit"
        )
    if blob.is_binary:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="File is non textual"
        )

    return blob.data.decode()
    
# TODO: Implement getProjectTree
