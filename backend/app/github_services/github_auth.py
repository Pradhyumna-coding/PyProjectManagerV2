import requests

from app.core.config import GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET


class GithubApis:
    USER_ACCESS_TOKEN = "https://github.com/login/oauth/access_token"
    GITHUB_USER = "https://api.github.com/user"
    GITHUB_USER_REPOS = "https://api.github.com/user/repos"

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
        }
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
        }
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
    )
    res.raise_for_status()

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return dict(data)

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
        }
    )

    data = res.json()
    if "error" in data:
        raise ValueError(data.get("error_description", data["error"]))

    return list(data)

