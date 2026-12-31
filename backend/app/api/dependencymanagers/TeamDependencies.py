from fastapi import Path, HTTPException
from starlette import status
from typing import Annotated

from app.api.dependencies import (
    DatabaseDependence,
    CurrentActiveUserDependence,
    TeamDependence,
)
from app.database.datamanagers.TeamDBManager import getTeamBySlug, getTeamRole
from app.datamodels.team import TeamRole


def getTeamDep(
    db:DatabaseDependence,
    teamSlug:Annotated[str, Path()]
    ):

    team = getTeamBySlug(db, teamSlug)
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team does not exists"
        )

    return team


def checkTeamAccess(
    db:DatabaseDependence,
    user:CurrentActiveUserDependence,
    team : TeamDependence):

    role = getTeamRole(db, team.team_id, user.user_id)

    if role not in [TeamRole.LEAD, TeamRole.CONTRIBUTOR]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user is not lead or contributor"
        )

    return user


def checkTeamLead(
    db:DatabaseDependence,
    user:CurrentActiveUserDependence,
    team : TeamDependence):

    role = getTeamRole(db, team.team_id, user.user_id)

    if role != TeamRole.LEAD:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current user is not team lead"
        )

    return user
