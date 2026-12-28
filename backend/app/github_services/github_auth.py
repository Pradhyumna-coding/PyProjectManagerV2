import requests

from app.core.config import GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
from app.core.security import generateGithubAppJwt
from app.datamodels.github_models import GithubUser


class GithubApis:
    USER_ACCESS_TOKEN = "https://github.com/login/oauth/access_token"
    GITHUB_USER = "https://api.github.com/user"
    GITHUB_USER_REPOS = "https://api.github.com/user/repos"

    GITHUB_INSTALLATION_TOKEN = "https://api.github.com/applications/{client_id}/grant"
    GITHUB_INSTALLATION = "https://api.github.com/app/installations/{installation_id}"

def getTokensFromCode(code:str):
    """Get user access and refresh token from given code

    Args:
        code: the code given by GitHub

    Returns:
        dict containing response from POST request

    Raises:
        HTTPError: If the request was not successful
        ValueError: If error occurred from GitHub side
    """
    res = requests.post(
        GithubApis.USER_ACCESS_TOKEN,
        headers={"Accept": "application/json"},
        json={
            "client_id" : GITHUB_CLIENT_ID,
            "client_secret" : GITHUB_CLIENT_SECRET,
            "code" : code,
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)

def refreshTokens(
    refreshToken : str
):
    """Get new tokens from GitHub for Authorization

    Args:
        refreshToken: previous refresh tokens

    Returns:
        dict containing response from POST request

    Raises:
        HTTPError: If the request was not successful
        ValueError: If error occurred from GitHub side
    """
    res = requests.post(
        GithubApis.USER_ACCESS_TOKEN,
        headers={"Accept": "application/json"},
        json={
            "client_id" : GITHUB_CLIENT_ID,
            "client_secret" : GITHUB_CLIENT_SECRET,
            "grant_type" : "refresh_token",
            "refresh_token" : refreshToken
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)

def getGithubUserDetails(userAccessToken:str):
    """Get info about user from GitHub

    Args:
        userAccessToken: The user access token of the user

    Returns:
        dict containing response from GET request

    Raises:
        HTTPError: If the request was not successful
        ValueError: If error occurred from GitHub side
    """
    res = requests.get(
        GithubApis.GITHUB_USER,
        headers={
            "Authorization": f"Bearer {userAccessToken}",
            "Accept": "application/vnd.github+json", # mentioned in GitHub docs so that returned type is a json format
        },
        timeout=10
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)

def disconnectGithubUser(githubUser: GithubUser):
    """Function to ask GitHub to revoke user access tokens and uninstall this app for the user/\n
    This makes two requests to GitHub one to revoke the user access tokens and one more to remove the app installation

    Args:
        githubUser: The GitHub user details

    Raises:
        HTTPError: If the request were unsuccessful
        ValueError: If the request was unsuccessful
    """
    res = requests.delete(
        GithubApis.GITHUB_INSTALLATION_TOKEN.format(client_id=GITHUB_CLIENT_ID),
        auth=(GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET),
        headers={
            "Accept": "application/vnd.github+json",
        },
        json={
            "access_token": githubUser.user_access_token
        },
        timeout=10
    )
    res.raise_for_status()
    if res.status_code != 204:
        raise ValueError(res.text)

    res2 = requests.delete(
        GithubApis.GITHUB_INSTALLATION.format(installation_id=githubUser.installation_id),
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {generateGithubAppJwt()}",
        },
        timeout=10
    )
    res2.raise_for_status()


# Repos

def getGithubRepos(
    userAccessToken:str,
    private:bool|None = None,
    ):
    """Get all repos in GitHub of current user

    Args:
        userAccessToken: user Access Token of user from GitHub

    Returns:

    """

    res = requests.get(
        GithubApis.GITHUB_USER_REPOS,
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

