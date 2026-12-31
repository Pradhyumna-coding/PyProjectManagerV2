from fastapi import HTTPException
from sqlalchemy.orm import Session
from starlette import status

from app.database.datamanagers.TaskDBManager import getTaskById
from app.database.datamanagers.TeamDBManager import getTeamRole
from app.datamodels.project import ProjectRead
from app.datamodels.team import TeamRole
from app.datamodels.user import User


def checkTaskAccessDependence(
    db:Session,
    accessLevel:tuple[bool, TeamRole],
    taskId: str|None = None,
    currentUser: User|None = None,
    project: ProjectRead|None = None,
    assigned_to: str|None = None):
    """Function to check if user has creation and editing permission for a task

    Args:
        taskId: Check if task with given task id exists
        assigned_to: User to check role is assigned can be None
        db: Injected Database Session
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        currentUser: Injected Current user from token

    Raises:
        HTTPException HTTP_403_FORBIDDEN1: If current user is not lead or contributor
        HTTPException HTTP_403_FORBIDDEN2: If assigned to is given and assigned user is not part of project
        HTTPException HTTP_404_NOT_FOUND: If task is given and such a task does not exist
    """
    if accessLevel[1] not in (TeamRole.LEAD, TeamRole.CONTRIBUTOR):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user cannot modify tasks in this project",
        )

    if taskId and not getTaskById(db, taskId):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task does not exist"
        )

    # Check if assigned to exists and is part of team if it is a team
    if assigned_to:
        if project is None or currentUser is None:
            raise ValueError()

        if project.owner_user_id and assigned_to != currentUser.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Assigned user not part of project"
            )

        if project.owner_team_id and getTeamRole(
                db,
                project.owner_team_id, currentUser.user_id
        ) not in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Assigned user not part of project"
            )
