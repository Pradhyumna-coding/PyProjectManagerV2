import pygit2
from pygit2 import Repository, GitError, Blob, Tree, Commit
from pathlib import Path
from fastapi.exceptions import HTTPException
from fastapi import status
from contextlib import contextmanager

from app.datamodels.git_models import (
    GitBranch, GitTreeEntry, GitTreeLayer, GitCommit,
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

def getBranches(repo:Repository, localOnly):
    """Returns a list of branches in repo
    
    Args:
        localOnly: Give repos that are local only
        repo: Repository of which branches should be returned
        
    Returns:
        list[GitBranch] containing name of all branches
    """
    branches = [GitBranch(branch_name=branch, is_local=True) for branch in list(repo.branches.local)]
    if not localOnly:
        branches+= [GitBranch(branch_name=branch, is_local=False) for branch in list(repo.branches.remote)]

    return branches

def getFileBlob(
    repo:Repository,
    internalTreePath:str,
    root_tree : Tree
    ):
    f"""Get file contents of file at given internal path in repo
    
    Args:
        root_tree: Tree from which the file must be found
        repo: Repository of project
        internalTreePath: Internal path in tree

    Returns:
        str containing the file contents
        
    Raises:
        HTTPException HTTP_404_NOT_FOUND: If given path is not found on tree        
        HTTPException HTTP_400_BAD_REQUEST: If given path points to a folder instead of a file
        HTTPException HTTP_413_CONTENT_TOO_LARGE: If given file is larger than {MAX_FILE_SIZE // (1024 * 1024)} MB
        HTTPException HTTP_415_UNSUPPORTED_MEDIA_TYPE: If given file is non-textual
    """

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
    

def getRepoTreeLayer(
    internalTreePath:str,
    root_tree : Tree
):
    """Get single layer depth of internal tree of given repo
    Returns only single layer depth so call recursively to get entire structure

    Args:
        internalTreePath:
        repo: Repository to get tree of
        root_tree: Tree from which the layer should be given

    Returns:
        GitTreeLayer containing entries of objects inside given folder path

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If given path is not found
        HTTPException HTTP_400_BAD_REQUEST : If given path is ot a file instead of folder
    """

    clean_path = internalTreePath.strip("/")
    if not clean_path:
        entry = root_tree
    else:
        try:
            entry = root_tree[clean_path]
        except KeyError:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Folder path not found"
            )

    if entry.type_str != "tree":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Given path is to a file not folder"
        )

    entries = [GitTreeEntry(
        name = f.name,
        path=internalTreePath.strip("/"),
        type= "folder" if f.type_str == "tree" else "file",
        sha=str(f.id),
    ) for f in entry ]

    return GitTreeLayer(
        path=internalTreePath,
        entries=entries
    )


def getBranchHeadCommit(
    repo: Repository,
    branch:str
):
    """Get the HEAD commit details of given branch

    Args:
        repo: Git Repository
        branch: The branch whose head commit should be returned

    Returns:
        GitCommit model containing details of the commit

    Raises:
        GitError: If the branch or commit does not exist
    """
    commit = repo.revparse_single(branch).peel(Commit)

    return GitCommit.model_validate(commit)

def getCommitById(
    repo: Repository,
    commitSha : str
):
    """Get commit details of given commit sha

    Args:
        repo: Git Repository
        commitSha: The commit sha of commit to return

    Returns:
        GitCommit model containing details of the commit

    Raises:
        GitError: If the branch or commit does not exist
    """
    commit = repo.get(commitSha).peel(Commit)

    return GitCommit.model_validate(commit)

def getCommitChain(
    repo: Repository,
    lastCommitSha: str,
    requiredDepth:int
):
    """Get dict containing id with GitCommit to make a graph of commits.\n
    Searches for given depth and returns a dict with their ids and corresponding GitCommit

    Args:
        repo: Repository
        lastCommitSha: Commit sha of commit to start from
        requiredDepth:

    Returns:
        dict[str, GitCommit] which is GitCommit.id: GitCommit

    Raises:
        GitError if last commit is not found
    """

    def recurseCommitChain(
        currentDepth: int,
        commitDict: dict[str, GitCommit],
        lastCommit: Commit
    ):
        if currentDepth<=0:
            return

        for parent in lastCommit.parents:
            if str(parent.id) not in commitDict:
                parentCommit = GitCommit.model_validate(parent)
                commitDict[parentCommit.id] = parentCommit
                recurseCommitChain(
                    currentDepth-1, commitDict, parent
                )
    try:
        commit: Commit = repo.get(lastCommitSha).peel(Commit)
    except GitError:
        raise
    headCommit = GitCommit.model_validate(commit)
    commitDict = {headCommit.id: headCommit}
    recurseCommitChain(requiredDepth-1, commitDict, commit)

    return commitDict
