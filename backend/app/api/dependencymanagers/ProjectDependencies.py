from fastapi import Path, HTTPException, Depends
from sqlalchemy.orm import Session
from starlette import status
from typing import Annotated

from app.api.dependencies import (
    DatabaseDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.database.datamanagers.ProjectDBManager import getProjectBySlug
from app.database.datamanagers.TeamDBManager import getTeamRole
from app.datamodels.project import ProjectRead
from app.datamodels.team import TeamRole


def getProjectDep(db:DatabaseDependence,projectSlug:Annotated[str, Path()]):
    """Function to inject the project from project slug in url path

    Args:
        db: Injected Database Session
        projectSlug : Project slug of project to search for

    Returns:
        ProjectRead model of the project in the database

    Raises:
        HTTPException : With 404 Not found error if the project does not exist
    """


    project = getProjectBySlug(db, projectSlug)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        )

    return project


def getUserProjectAccess(db:Session, project:ProjectRead, userId:str):
    """Function to get a user's level of access to a project. \n
    Returns a tuple containing if the user has access and the access level. \n
    NOTE: It does not check if the project is private or public which must be done separately. \n
    If the project is owned by the user returns (True, `TeamRole.LEAD`).
    If the project is owned by a team returns the access and team role of the user.

    Args:
        db : Database session
        project : The project of which access has to be accessed
        userId : User id of the user

    Returns:
        Tuple (hasAccess, teamRole)\n
        If the user does not have access gives (False, `TeamRole.DEFAULT`).
    """

    if project.owner_user_id:
        if project.owner_user_id==userId:
            return (True, TeamRole.LEAD)
        else:
            return (False, TeamRole.DEFAULT)

    userRole = getTeamRole(db, project.owner_team_id, userId)
    if not userRole:
        return (False, TeamRole.DEFAULT)
    else:
        return (True, userRole)


ProjectDependence = Annotated[ProjectRead, Depends(getProjectDep)]
"""Dependency Injection for injecting the project from project slug in url"""


def checkProjectAccessDep(
    db:DatabaseDependence,
    project:ProjectDependence,
    currentUser:CurrentActiveUserDependence):
    hasAccess, userRole = getUserProjectAccess(db, project, currentUser.user_id)

    if (project.is_private) and (not hasAccess):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current User cannot access the project"
        )

    return (hasAccess, userRole)


UserProjectAccessDependence = Annotated[tuple[bool, TeamRole], Depends(
    checkProjectAccessDep
)]
"""Dependency Injection that checks the if current user has access to a project and his level of access.\n
If private project and user has no access then raises forbidden error else allows.\n
Automatically checks if project is owned by a user or a team and injects the level of access."""
