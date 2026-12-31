from sqlite3 import IntegrityError

from fastapi import APIRouter, Body, HTTPException, Query, Path
from starlette import status

from app.api.dependencies import *
from app.api.dependencymanagers.TeamDependencies import (
    TeamDependence,
    TeamAccessDependence, TeamLeadDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.database.datamanagers.TeamDBManager import (
    getTeamRole,
    getTeamById,
    getTeamMemberDb,
    getTeamMembersDb,
    getTeamIdsUser,
    createTeamDb,
    addMemberDb,
    patchTeamDb, updateTeamLead, patchTeamMemberDb, deleteTeamDb, deleteTeamMemberDb,
)
from app.database.datamanagers.UserDBManager import getUserById, getUserByName
from app.datamodels.team import (
    TeamCreate,
    TeamMembersAdd,
    TeamInfo,
    TeamMembersInfo,
    TeamMemberUpdate,
    TeamUpdate, TeamRole,
)

router = APIRouter(tags=["teams"])

##################################
# Post
##################################

@router.post("/teams/",response_model=TeamInfo,status_code=201,description="team successfully created")
def create_team(
    db:DatabaseDependence,
    teamDetails: Annotated[TeamCreate, Body()],
    current_user:CurrentActiveUserDependence
    ):
    """Endpoint to create a new team by current user
    The current user is added as team lead and automatically updated in members table

    Args:
        db : Injected database
        teamDetails : details of new team to create
        current_user : Current user who sent the request

    Returns:
        TeamInfo model of created team

    Raises:
        HTTPException HTTP_409_CONFLICT : If team existed or database constraint violated
    """
    try:
        new_team = createTeamDb(db, teamDetails, current_user)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Team already exists or a database constraint was violated"
        )

    # Update Team Members table to add current_user as lead
    leadMember = TeamMembersAdd.model_validate(
        {
            "user_id" : current_user.user_id,
            "role" : TeamRole.LEAD,
        }
    )
    addMemberDb(db, new_team.team_id, leadMember)
    return new_team


@router.post(
    "/teams/{teamSlug}/members/add",
    response_model=TeamMembersInfo,
    status_code = 201,
    description="successfully added")
def add_team_member(
    db : DatabaseDependence,
    team: TeamDependence,
    member : Annotated[TeamMembersAdd, Body()],
    current_user : TeamLeadDependence
    ):
    """Endpoint to add member to team

    Args:
        db : Database dependence
        team : TeamInfo model injected from team slug
        member : Details of user to add
        current_user : User who sent the request and is also verified to be team lead

    Returns:
        TeamMemberInfo model of added member if they were added successfully

    Raises:
        HTTPException HTTP_422_UNPROCESSABLE_CONTENT : If member role is set to TeamRole.DEFAULT
        HTTPException HTTP_404_NOT_FOUND : If member to be added not found
        HTTPException HTTP_409_CONFLICT : If member already exists
        HTTPException HTTP_409_CONFLICT : If database constraint was violated
    """

    # Ensure the team role is valid
    if member.role==TeamRole.DEFAULT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid Team Role"
        )

    # Ensure the member added actually exists
    existingUser = getUserById(db, member.user_id)
    if not existingUser:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member to be added not found"
        )

    # Check if member is already part of the team
    existRole = getTeamRole(db, team.team_id, member.user_id)
    if existRole:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Team Member already exists"
        )

    try:
        addedMember = addMemberDb(db, team.team_id, member)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Member already exists or a database constraint was violated"
        )

    return addedMember

##################################
# Get
##################################

@router.get("/teams", response_model=list[TeamInfo], status_code=200)
def getUserTeams(
    db:DatabaseDependence,
    currentUser:CurrentActiveUserDependence,
    role : Annotated[TeamRole|None,Query()] = None,
    limit: Annotated[int, Query()] = 10
):
    """Endpoint to get teams of current logged-in user
    Filter based on role of user in the team

    Args:
        db: Injected Database session
        limit: Number of Teams to return, default is set to 10
        currentUser: Injected Current user
        role: Filter based on required role, if nothing given takes all

    Returns:
        list[TeamInfo] model containing all teams currentUser is in applying the filter

    Raises:
        HTTPException HTTP_422_UNPROCESSABLE_CONTENT : If role is given as DEFAULT
    """
    if role==TeamRole.DEFAULT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid Team Role"
        )

    teamIds = getTeamIdsUser(db, currentUser.user_id, limit, role)

    return [getTeamById(db, teamId) for teamId in teamIds]


@router.get("/teams/{teamSlug}",response_model=TeamInfo,status_code= 200)
def get_team(
    team : TeamDependence
):
    """Endpoint to get team details from team slug

    Args:
        team: Injected TeamInfo from teamSlug in path

    Returns:
        TeamInfo model of team with teamSlug
    """
    return team

@router.get("/teams/{teamSlug}/members",response_model = list[TeamMembersInfo],status_code= 200,description ="Success")
def get_team_members(
    team : TeamDependence,
    db : DatabaseDependence,
    role : Annotated[TeamRole|None, Query()] = None,

):
    """Endpoint to get all team members of a team
    If role is mentioned and not DEFAULT then members are filtered based on that

    Args:
        role: Filter based on given role which cannot be DEFAULT
        team : Injected TeamInfo from teamSlug in path
        db : Injected Database

    Returns:
        list[TeamMembersInfo] if the team and members exists
    """
    if role == TeamRole.DEFAULT:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid TeamRole"
        )

    return getTeamMembersDb(db, team.team_id, role)

@router.get("/teams/{teamSlug}/members/{username}",status_code= 200,response_model = TeamMembersInfo)
def get_team_user_info(
    team : TeamDependence,
    username : Annotated[str, Path()],
    db : DatabaseDependence):
    """Endpoint to return member details of given team and username
    Checks if the user with username exists
    and returns their member details if they are part of the team

    Args:
        team: TeamInfo model of team injected using teamSlug
        username: username of member in the team
        db:  Injected Database

    Returns:
        TeamMembersInfo model of member details in database

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If user with username is not found
        HTTPException HTTP_404_NOT_FOUND : If details of member is not found
    """

    # Check if user with username exists
    browseUser = getUserByName(db, username)
    if not browseUser or not browseUser.disabled:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with username does not exist"
        )

    #Check if user is part of the team and return their details if they are
    memberInfo = getTeamMemberDb(db, team.team_id, browseUser.user_id)
    if not memberInfo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member details not found"
        )

    return memberInfo



##################################
# Patch
##################################

@router.patch("/teams/{teamSlug}",status_code=200,response_model=TeamInfo,description="Success")
def patchTeam(
    db: DatabaseDependence,
    team : TeamDependence,
    teamUpdate: Annotated[TeamUpdate, Body()],
    user:TeamAccessDependence
    ):
    """Endpoint to update team details

    Args:
        db: Injected Database
        team: Injected team details from teamSlug
        teamUpdate: team details to be updated
        user : User who sent the request, checks if they have access to modify the team

    Returns:
        TeamInfo model of updated team data

    Raises:
        HTTPException HTTP_409_CONFLICT : If a database constraint is violated
    """

    try:
        return patchTeamDb(db, team.team_id, teamUpdate)

    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Team update violates a database constraint"
        )

@router.patch("/teams/{teamSlug}/members/{username}",status_code=204)
def patchTeamMember(
    db: DatabaseDependence,
    team:TeamDependence,
    username: Annotated[str, Path()],
    currentLead:TeamLeadDependence,
    payload: Annotated[TeamMemberUpdate, Body()]):
    """Update team member info which is role of the member
    The user who sent the request must be team lead
    If updating lead it automatically updates in both databases
    Notes:
        To modify lead role they must assign new lead which makes them a contributor
        then new lead should subsequently modify old lead role from contributor to anything else.\n
        To delete a member set their role as default which will result in them being deleted.

    Args:
        db:Injected Database
        team: Injected TeamInfo from teamSlug in Path
        username: username of user whose details is supposed to be changed
        currentLead: User who sent request and has to be Team Lead
        payload : details that has to be updated which is role

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If user with username does not exist
        HTTPException HTTP_404_NOT_FOUND : If user with username is not part of team
        HTTPException HTTP_403_FORBIDDEN : If lead modifies his role without assigning a new lead
    """
    member = getUserByName(db, username)
    # Make sure member exists
    if not member and not member.disabled:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with username not found"
        )

    #Make sure they actually are member
    role = getTeamRole(db, team.team_id, member.user_id)
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with username not part of team"
        )
    # The lead cannot change his role without assigning a new lead
    if member.user_id == currentLead.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lead cannot modify their role without changing the lead"
        )

    # Check team lead change
    # Make sure the lead is changing to someone else not themselves
    if payload.role==TeamRole.LEAD:
        patchTeamMemberDb(db, team.team_id, member.user_id, payload)
        updateTeamLead(db, team.team_id, member.user_id)
        # make current lead to be contributor
        patchTeamMemberDb(db, team.team_id,
            currentLead.user_id, TeamMemberUpdate(role=TeamRole.CONTRIBUTOR))
        return

    # If it is setting role to default then delete the member
    if payload.role==TeamRole.DEFAULT:
        deleteTeamMemberDb(db, team.team_id, member.user_id)
        return

    patchTeamMemberDb(db, team.team_id, member.user_id, payload)


##################################
# Delete
##################################

""" deleting team using team_id """
@router.delete("/teams/{teamSlug}",status_code= 204,description="Success")
def delete_team(
    db : DatabaseDependence,
    team : TeamDependence,
    leadUser:TeamLeadDependence):
    """Endpoint to delete a team

    Args:
        db: Injected Database
        team: Team to be deleted injected from teamSlug
        leadUser: User who sent the request and has to be team lead
    """

    deleteTeamDb(db, team.team_id)