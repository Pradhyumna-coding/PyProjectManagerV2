from datetime import datetime

import requests

from app.core.util import formatISO8601
from app.datamodels.project import ProjectRead
from app.github_services.github_auth import GithubApis


def getGithubRepos(
    userAccessToken:str,
    private:bool|None = None,
    ):
    """Get all repos' metadata of current user in GitHub

    Args:
        userAccessToken: user Access Token of user from GitHub

    Returns:
        response JSON from GitHub which is alist of metadata of a repo

    Raises:
        HTTPError: If the request was unsuccessful
        ValueError : If the request was unsuccessful
    """

    res = requests.get(
        GithubApis.USER_REPOS,
        headers={
            "Authorization": f"Bearer {userAccessToken}",
            "Accept": "application/vnd.github+json",
        },
        params={
            "visibility":
                "all" if private is None else ("public" if not private else "private")
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return list(data)

def getGithubRepoById(
    userAccessToken:str,
    repoId:int
):
    """Get repo metadata of a repo with repoId from GitHub

    Args:
        userAccessToken: user Access Token of user from GitHub
        repoId: The repo id of repo in GitHub

    Returns:
        dict response JSON from GitHub

    Raises:
        HTTPError: If the request was unsuccessful
        ValueError : If the request was unsuccessful
    """

    res = requests.get(
        GithubApis.REPO_BY_ID.format(repoId=repoId),
        headers={
            "Authorization": f"Bearer {userAccessToken}",
            "Accept": "application/vnd.github+json",
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)

def createGithubRepo(
    userAccessToken:str,
    projectDetails:ProjectRead,
    private: bool = True,
):
    """Create a repo with given details in GitHub

    Args:
        private: Whether the uploaded repo should be private or public
        userAccessToken: user Access Token of user from GitHub
        projectDetails: The details of the repo to be created

    Returns:
        dict response JSON from GitHub

    Raises:
        HTTPError: If the request was unsuccessful
        ValueError : If the request was unsuccessful
    """
    res = requests.post(
        GithubApis.REPO_CREATE,
        headers={
            "Authorization": f"Bearer {userAccessToken}",
            "Accept": "application/vnd.github+json",
        },
        json={
            "name": projectDetails.project_name,
            "description": projectDetails.description,
            "private": private,
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)


def getGithubRepoCommits(
    userAccessToken:str,
    owner_repo:str,
    since: datetime|None = None,
    until: datetime | None = None,
    per_page : int|None = None,
    page : int|None = None
):
    """Get commit history of repo with required parameters

    Args:
        userAccessToken: ser Access Token of user from GitHub
        owner_repo: The owner/repo string to identify a repo in GitHub
        since: Filter commits since given time
        until: Filter commits until given time
        per_page: The number of commits to be returned if using as per_page, GitHub sets this as 30
        page: The page number if using per_page, GitHub sets this to 1

    Returns:
        list[dict] res from GitHub

    Raises:
        HTTPError : If the request was unsuccessful
        ValueError : If the request was unsuccessful
    """
    params = {}
    if since:
        params["since"] = formatISO8601(since)
    if until:
        params["until"] = formatISO8601(until)
    if per_page:
        params["per_page"] = per_page
    if page:
        params["page"] = page

    res = requests.get(
        GithubApis.REPO_COMMITS.format(owner_repo=owner_repo),
        headers={
            "Authorization": f"Bearer {userAccessToken}",
            "Accept": "application/vnd.github+json",
        },
        params=params,
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return list(data)

