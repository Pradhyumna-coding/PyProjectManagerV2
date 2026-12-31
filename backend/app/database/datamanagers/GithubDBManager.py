from datetime import timedelta
from sqlalchemy import select, insert, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import ensure_utc
from app.core.security import createUUID, encrypt
from app.core.util import nowUTC
from app.database.dataschemas.github import (
    GithubUser as GithubUserDb,
    GithubRepo as GithubRepoDb,
)
from app.datamodels.github_models import (
    GithubConnectionStatus,
    GithubUser as GithubUserPy,
    GithubRepoLinkless,
    GithubRepo as GithubRepoPy, GithubSyncStatus,
)


def addGithubUserConnection(
    db:  Session,
    res :dict,
    userId : str,
    installation_id:int,
    userData:dict
):
    """Function to add a new GitHub user link

    Args:
        userData: The GitHub user data from user endpoint
        db: Database Session
        installation_id: The installation is given by GitHub when user install the app
        res:  The response JSON from GitHub
        userId: The current user's id

    Raises:
        IntegrityError: If database error occurs
    """
    existing  = db.scalar(select(GithubUserDb).where(GithubUserDb.user_id==userId))
    currentTime = nowUTC()
    if existing:
        updateValues = {
            "github_user_id": userData["id"],
            "github_username": userData["login"],
            "installation_id": installation_id,
            "encrypted_user_access_token": encrypt(res["access_token"]),
            "user_access_token_expiry": ensure_utc(currentTime + timedelta( seconds=res["expires_in"] )),
            "encrypted_refresh_token": encrypt(res["refresh_token"]),
            "refresh_token_expiry": ensure_utc(currentTime + timedelta(seconds=res["refresh_token_expires_in"])),
            "status": GithubConnectionStatus.ACTIVE,
            "created_at": currentTime,
            "updated_at": currentTime
        }
        stmt = (update(GithubUserDb)
                .where(GithubUserDb.connection_id==existing.connection_id)
                .values(**updateValues))
    else:

        insertValues = {
            "connection_id" : createUUID(),
            "user_id" : userId,
            "github_user_id" : userData["id"],
            "github_username" : userData["login"],
            "installation_id": installation_id,
            "encrypted_user_access_token" : encrypt(res["access_token"]),
            "user_access_token_expiry" : ensure_utc(currentTime + timedelta( seconds=res["expires_in"] )),
            "encrypted_refresh_token" : encrypt(res["refresh_token"]),
            "refresh_token_expiry" : ensure_utc(currentTime + timedelta(seconds=res["refresh_token_expires_in"])),
            "status":GithubConnectionStatus.ACTIVE,
            "created_at" : currentTime,
            "updated_at" : currentTime
        }

        stmt = (insert(GithubUserDb).values(**insertValues))

    try:
        db.execute(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

def getGithubUserDb(db:Session,userId:str):
    """Get GitHub user details from userId of user in this app

    Args:
        db: Database Session
        userId: User id of user

    Returns:
        datamodels.github_models.GithubUser model of the user if available else None
    """

    stmt = select(GithubUserDb).where(GithubUserDb.user_id==userId)

    data = db.scalar(stmt)
    if not data:
        return None

    return GithubUserPy.model_validate(data)

def updateConnectionStatus(
    db: Session,
    newStatus:GithubConnectionStatus,
    connectionId: str
):
    """Update connection status of a user

    Args:
        db: Database Session
        newStatus: New status to be updated
        connectionId: The connection id which is primary key in the database
    """
    stmt = (update(GithubUserDb)
            .where(GithubUserDb.connection_id==connectionId)
            .values(status = newStatus))

    db.execute(stmt)
    db.commit()

def deleteGithubUser(db:Session, connectionId:str):
    """Delete the row of connection of the user in the database.\n
    The existence of the connection must be verified separately

    Args:
        db: Database Session
        connectionId: The primary key of connection in database
    """

    stmt = delete(GithubUserDb).where(GithubUserDb.connection_id==connectionId)
    db.execute(stmt)
    db.commit()

def updateTokens(db:Session, res:dict, connectionId:str):
    """Update tokens and their expiry time
    res is the JSON result from user access toke api

    Args:
        connectionId: The connection id which is primary key in the database
        db: Database session
        res: dict containing the data
    """
    currentTime = nowUTC()
    updateValues =  {
        "encrypted_user_access_token" : encrypt(res["access_token"]),
        "user_access_token_expiry" : ensure_utc(currentTime + timedelta( seconds=res["expires_in"] )),
        "encrypted_refresh_token" : encrypt(res["refresh_token"]),
        "refresh_token_expiry" : ensure_utc(currentTime + timedelta(seconds=res["refresh_token_expires_in"])),
        "status" : GithubConnectionStatus.ACTIVE
    }

    stmt = (update(GithubUserDb)
            .where(GithubUserDb.connection_id==connectionId)
            .values(**updateValues))

    db.execute(stmt)
    db.commit()


# Repos

def getRepoByGithubIdDb(db:Session, repoId:int):
    """Get repo details in database from its id

    Args:
        db: Database session
        repoId: The GitHub repo id of the repo

    Returns:
        datamodels.github_model.GithubRepo model of repo if it exists else None
    """

    stmt = select(GithubRepoDb).where(GithubRepoDb.github_repo_id==repoId)
    repo = db.scalar(stmt)

    if not repo:
        return None

    return GithubRepoPy.model_validate(repo)

def getRepoByProjectIdDb(db:Session, projectId:str):
    """Get repo details in database from project id of the project to which it is linked

    Args:
        db: Database session
        projectId: Project id of linked project

    Returns:
        datamodels.github_model.GithubRepo model of repo if it exists else None
    """

    stmt = select(GithubRepoDb).where(GithubRepoDb.project_id==projectId)
    repo = db.scalar(stmt)

    if not repo:
        return None

    return GithubRepoPy.model_validate(repo)

def addRepoLinkDb(db:Session, projectLink:GithubRepoPy):
    """Add a link of GitHub repo in database

    Args:
        db: Database session
        projectLink: The link details

    Returns:
        projectLink if the link was created

    Raises:
        IntegrityError: If database conflict occurred
    """

    insertValues = projectLink.model_dump()
    stmt = insert(GithubRepoDb).values(**insertValues).returning(GithubRepoDb)

    try:
        newLink = db.scalar(stmt)
        db.commit()
        return GithubRepoPy.model_validate(newLink)
    except IntegrityError:
        db.rollback()
        raise

def syncRepoMetadata(
    db:Session,
    oldData: GithubRepoPy,
    newData: dict,
    commitDb = True
):
    """Sync details of a GitHub repo with the database.\n
    The existence of the repo in database must be verified separately
    and that data should be given here as oldData.\n
    This does not update commit related details of the repo, only updates metadata,
    use a separate function to sync those details.\n
    If this function is being called in bulk sync then set commitDb to False and commit db later

    Args:
        db: Database session
        oldData: The old data in the database
        newData: The new data from GitHub API
        commitDb: If the db should be committed after making the update

    Returns:
        datamodels.github_model.GithubRepo with all the new details
    """
    updateValues = {}

    if oldData.github_repo_name!=newData["full_name"]:
        updateValues["github_repo_name"] = newData["full_name"]
    if oldData.default_branch!=newData["default_branch"]:
        updateValues["default_branch"] = newData["default_branch"]
    if oldData.is_private_github!=newData["private"]:
        updateValues["is_private_github"] = newData["private"]
    # TODO: Check the commits on default_branch and update other details

    if updateValues:
        stmt = (update(GithubRepoDb)
                .where(GithubRepoDb.link_id==oldData.link_id)
                .values(**updateValues)
                .returning(GithubRepoDb))
        updatedRepo = db.scalar(stmt)
        if commitDb:
            db.commit()

        return GithubRepoPy.model_validate(updatedRepo)

    return oldData


def syncReposMetadata(
    db:Session,
    reposData:list[dict],
    linkedOnly:bool = False
):
    """Sync multiple repos metadata with database.\n
    If the repo is not linked yet it is ignored

    Args:
        linkedOnly: To return only linked repos data
        reposData: The response from GitHub containing all GitHub repos of user
        db: Database Session

    Returns:
        list[GithubRepoLinkless] which is similar to GithubRepo but if not linked contains None in those details
    """
    syncedRepos: list[GithubRepoLinkless] = []
    for repoData in reposData:
        repoDb = getRepoByGithubIdDb(db, repoData["id"])
        if repoDb:
            syncedRepos.append(GithubRepoLinkless.model_validate(
                    syncRepoMetadata(db, repoDb, repoData, commitDb=False)
                )
            )
        elif not linkedOnly:
            syncedRepos.append(
                GithubRepoLinkless(
                    github_repo_id=repoData["id"],
                    github_repo_name = repoData["full_name"],
                    is_private_github = repoData["private"],
                    default_branch=repoData["default_branch"]
                )
            )
    db.commit()

    return syncedRepos

def updateRepoSyncStatus(
    db:Session,
    linkId:str,
    github_ahead:int,
    github_behind:int,
    commitSha:str|None = None
):
    """Function to update the sync status of a project with respect to its repo in GitHub.\n
    Auto calculates the sync status and updates.\n
    If commitSha is given it means the sync has happened
    and updates the last_synced_commit and last_synced_at


    Args:
        db: Database Session
        linkId: Link id of the link of project
        github_ahead: Count by which GitHub is ahead
        github_behind: Count by which GitHub is behind
        commitSha: If given updates last_synced_commit and last_synced_at

    Returns:
        GithubRepoPy model of the updated repoLink

    Raises:
        IntegrityError: If database error occurred
    """

    if github_ahead>0 and github_behind>0:
        syncStatus = GithubSyncStatus.DIVERGED
    elif github_ahead>0 or github_behind>0:
        syncStatus = GithubSyncStatus.RESYNC
    else:
        syncStatus = GithubSyncStatus.UP_TO_DATE

    stmt = (update(GithubRepoDb)
            .where(GithubRepoDb.link_id==linkId)
            .values(
        github_ahead_count = github_ahead,
        github_behind_count = github_behind,
        sync_status = syncStatus,
        ).returning(GithubRepoDb))

    if commitSha:
        stmt = stmt.values(last_synced_commit=commitSha, last_synced_at=nowUTC())

    try:
        repoLink = db.scalar(stmt)
        db.commit()
        return GithubRepoPy.model_validate(repoLink)

    except IntegrityError:
        db.rollback()
        raise

def removeRepoLinkDb(db:Session,linkId:str):
    """Delete a repo link to GitHub.\n
    The existence of the link must be verified separately

    Args:
        db: Database session
        linkId: The primary key of the table
    """

    stmt = delete(GithubRepoDb).where(GithubRepoDb.link_id==linkId)
    db.execute(stmt)
    db.commit()
