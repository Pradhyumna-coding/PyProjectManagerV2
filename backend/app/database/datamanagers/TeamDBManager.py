from datetime import datetime, timezone

from sqlalchemy import select, insert, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.dataschemas.team import Team_Member as Team_MemberDb, Team as TeamDb
from app.datamodels.team import (
    TeamInfo,
    TeamMembersInfo,
    TeamRole,
    TeamCreate,
    TeamMembersAdd, TeamUpdate, TeamMemberUpdate,
)


def getTeamRole(db:Session, teamId:str, userId:str):
    """Get the role of the user in given team
    Since DEFAULT is never stored this will never return role as DEFAULT

    Args:
        db : Database Session
        teamId: Id of team
        userId : Id of user

    Returns:
        TeamRole model of the user or None if the user is not part of the team
    """
    stmt = (
        select(Team_MemberDb.role)
        .where(
            Team_MemberDb.team_id == teamId,
            Team_MemberDb.user_id == userId
        )
    )

    role = db.scalar(stmt)

    return role


def getTeamById(db:Session,team_id : str):
    """ Get the team by team id

    Args:
        db : Database session
        team_id : Team id of team to return

    Returns:
        Team_Info model of team in database if it exists else None
    """
    stmt = (
        select(TeamDb)
        .where(
            TeamDb.team_id == team_id,
        )
    )
    team = db.scalar(stmt)
    if not team:
        return None

    teamPy = TeamInfo.model_validate(team)
    return teamPy


def getTeamBySlug(db:Session,teamSlug : str):
    """ Get the team by team slug

    Args:
        db : Database session
        teamSlug : Slug of team to return

    Returns:
        Team_Info model of team in database if it exists else None
    """
    stmt = (
        select(TeamDb)
        .where(
            TeamDb.slug == teamSlug,
        )
    )
    team = db.scalar(stmt)
    if not team:
        return None

    teamPy = TeamInfo.model_validate(team)
    return teamPy


def getTeamMemberDb(db : Session, teamId:str, userId:str):
    """Get Team Member details from given team id and member id

    Args:
        db: Database session
        teamId: Team id of team for which member details are to be found
        userId: user id of member to be found

    Returns:
        TeamMemberInfo model of team member details in database if it exists else None
    """
    stmt = select(Team_MemberDb).where(
        Team_MemberDb.team_id==teamId,
        Team_MemberDb.user_id==userId
    )

    member = db.scalar(stmt)
    if not member:
        return None

    return TeamMembersInfo.model_validate(member)


def getTeamMembersDb(db:Session, teamId:str, role=None):
    """Get all team members of team with given teamId
    Filtering also happens based on role if given

    Args:
        db: Database session
        teamId: teamId of team whose members are to be returned
        role : Role on which filter is applied, if None no filter is applied

    Returns:
        list[TeamMembersInfo] containing role and other details of all members
    """
    stmt = select(Team_MemberDb).where(Team_MemberDb.team_id==teamId)

    if role:
        stmt=stmt.where(Team_MemberDb.role==role)

    members = db.scalars(stmt).all()

    return [TeamMembersInfo.model_validate(member) for member in members]


def getTeamIdsUser(
    db:Session,
    userId:str,
    limit:int,
    role:TeamRole|None = None,
):
    """Function to get teamIds of all teams whose member is user with id userId.\n
    Apply filter role to get teams where user has given role

    Args:
        db: Database session
        userId: User id of user to search for
        limit: maximum number of ids to return
        role: Filter based on role of user

    Returns:
        list[str] containing list of team ids applying required filters
    """
    stmt = (select(Team_MemberDb.team_id)
            .where(Team_MemberDb.user_id==userId)
            .limit(limit))

    if role:
        stmt = stmt.where(Team_MemberDb.role==role)

    teamIds = db.scalars(stmt).all()

    return list(teamIds)


def createTeamDb(db:Session,team:TeamCreate,current_user):
    """Creates new team in the database
    Adds team lead and creation time and by using current_user

    Args :
        db : Database Session
        team : Team_Create model containing all details of the team
        current_user : User who sent the request

    Returns :
        Team_Info model of the team if created successfully

    Raises:
        IntegrityError: If database constraint is violated
    """
    insertValues = team.model_dump()
    insertValues["team_lead_id"] = current_user.user_id
    insertValues["created_by"] = current_user.user_id
    insertValues["created_at"] = datetime.now(timezone.utc)

    try:
        stmt = insert(TeamDb).values(**insertValues)

        db.execute(stmt)
        db.commit()

        return TeamInfo(**insertValues)

    except IntegrityError:
        db.rollback()
        raise


def addMemberDb(
    db:Session,
    team_id : str,
    member : TeamMembersAdd
    ):
    """Add a new member in the team if his role is not TeamRole.DEFAULT
    Adds new member with current time as joined_at time.
    If member role is TeamRole.DEFAULT does not add it and returns None

    Args:
        db : Database Session
        team_id : team id of team to which member must be added
        member : details to add a team member

    Returns:
        Team_Members_Info model of member if successfully created
        None if member role is TeamRole.DEFAULT

    Raises:
        IntegrityError: If database constraint is violated
    """
    if member.role == TeamRole.DEFAULT:
        return None

    insertValues = member.model_dump()
    insertValues["team_id"] = team_id
    insertValues["joined_at"] = datetime.now(timezone.utc)

    try:
        stmt = insert(Team_MemberDb).values(**insertValues)

        db.execute(stmt)
        db.commit()

        return TeamMembersInfo(**insertValues)

    except IntegrityError:
        db.rollback()
        raise


def patchTeamDb(db : Session,team_id : str,teamUpdate : TeamUpdate):
    """Update team details

    Args:
        team_id: Team id of team to be modified
        db : Database session
        teamUpdate : details to change

    Returns:
        TeamInfo model of updated team

    Raises:
        IntegrityError: If database constraint is violated
    """
    values = teamUpdate.model_dump(exclude_none=True)
    try:
        stmt = (update(TeamDb)
                .where(TeamDb.team_id == team_id)
                .values(**values)
                .returning(TeamDb))
        updatedTeam = db.scalar(stmt)
        db.commit()

        return TeamInfo.model_validate(updatedTeam)

    except IntegrityError:
        db.rollback()
        raise


def updateTeamLead(db:Session, team_id:str, newLeadId:str):
    """Update the team lead
    This is required inspite of patchTeamDb  because TeamUpdate does not have team_lead_id as a field

    Args:
        db: Database Session
        team_id: Team id of team to update
        newLeadId: Id of new lead

    Returns:
        newLeadId is returned back if successfully changed else None
    """

    stmt = (update(TeamDb)
            .where(TeamDb.team_id==team_id)
            .values(team_lead_id=newLeadId)
            .returning(TeamDb.team_lead_id))
    leadId = db.scalar(stmt)
    db.commit()

    return leadId


def patchTeamMemberDb(
    db:Session,
    team_id : str,
    user_id : str,
    member : TeamMemberUpdate
    ):
    """Update team member table

    Args:
        db: Database Session
        team_id : team_id of team of member who should be updated
        user_id : user_id of member who should be updated
        member : details to change of member

    Returns:
        TeamMemberInfo model of updated info of team member
    """

    values = member.model_dump(exclude_none=True)
    stmt = (update(Team_MemberDb)
            .where(
            Team_MemberDb.team_id == team_id,
            Team_MemberDb.user_id == user_id)
            .values(**values)
            .returning(Team_MemberDb))
    updatedMember = db.scalar(stmt)
    db.commit()
    return TeamMembersInfo.model_validate(updatedMember)


def deleteTeamDb(db:Session,team_id:str):
    """Delete team with team_id

    Args:
        db: Database Session
        team_id: Team id fo team to delete
    """
    stmt = delete(TeamDb).where(TeamDb.team_id==team_id)

    db.execute(stmt)
    db.commit()


def deleteTeamMemberDb(db:Session, team_id:str, user_id:str):
    stmt = delete(Team_MemberDb).where(
        Team_MemberDb.team_id==team_id,
        Team_MemberDb.user_id==user_id
    )

    db.execute(stmt)
    db.commit()
