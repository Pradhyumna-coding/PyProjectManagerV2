from pygit2 import RemoteCallbacks, UserPass, Repository

from app.datamodels.github_models import GithubUser, GithubRepo
from app.datamodels.project import ProjectRead

GITHUB_REMOTE = "github"
DEFAULT_REF = "refs/heads/{default_branch}"
REMOTE_REF = "refs/heads/{remote_default_branch}"
REMOTE_TRACKING_REF = "refs/remotes/"+GITHUB_REMOTE+"/{remote_default_branch}"

def createPygitCallback(userAccessToken:str):
    return RemoteCallbacks(
        credentials=UserPass("x-access-token", userAccessToken)
    )


def createGithubRemote(
    repo:Repository,
    res:dict,
    projectDetails: ProjectRead
):
    githubRemote = repo.remotes.create(
        GITHUB_REMOTE,
        res["clone_url"],
        fetch=f"+{REMOTE_REF.format(remote_default_branch = res["default_branch"])}:"
              f"{REMOTE_TRACKING_REF.format(remote_default_branch = res["default_branch"])}"
    )
    repo.remotes.add_push(
        GITHUB_REMOTE,
        f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}:"
        f"{REMOTE_REF.format(remote_default_branch = res["default_branch"])}"
    )

    return githubRemote

def calcDiff(
    repo:Repository,
    project_default_branch:str,
    remote_default_branch:str
):
    """Get the difference between remote GitHub branch and local branch

    Args:
        repo: Git Repository
        project_default_branch: default branch name in local
        remote_default_branch: default branch name in GitHub

    Returns:
        tuple - (github_ahead, github_behind)
    """
    local_oid = repo.references[f"{DEFAULT_REF.format(default_branch = project_default_branch)}"].target
    remote_oid = repo.references[f"{REMOTE_TRACKING_REF.format(remote_default_branch = remote_default_branch)}"].target

    return repo.ahead_behind(remote_oid, local_oid)


def fetchGithub(
    repo:Repository,
    githubUser: GithubUser,
    projectDetails: ProjectRead,
    repoLink: GithubRepo
):
    githubRemote = repo.remotes[GITHUB_REMOTE]
    githubRemote.fetch(
        callbacks=createPygitCallback(githubUser.user_access_token)
    )

    return calcDiff(
        repo, projectDetails.default_branch, repoLink.default_branch
    )

def pushGithub(
    repo:Repository,
    githubUser: GithubUser,
    projectDetails: ProjectRead,
    remoteDefaultBranch:str
):
    githubRemote = repo.remotes[GITHUB_REMOTE]
    githubRemote.push(
        callbacks=createPygitCallback(githubUser.user_access_token),
        specs=[
            f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}:"
            f"{REMOTE_REF.format(remote_default_branch = remoteDefaultBranch)}"
        ]
    )

    # Update remote tracking branch to same local commit
    local_oid = (
        repo.references[f"{DEFAULT_REF.format(default_branch = projectDetails.default_branch)}"].target
    )
    repo.references[f"{REMOTE_TRACKING_REF.format(remote_default_branch = remoteDefaultBranch)}"].set_target(
        local_oid
    )
