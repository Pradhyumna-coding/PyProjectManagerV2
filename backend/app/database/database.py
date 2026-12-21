from datetime import datetime, timezone

from sqlalchemy import create_engine, select, insert, update
from sqlalchemy import delete
from sqlalchemy import event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import DATABASE_URL
from app.core.security import hashPassword

# User Models
from app.datamodels.user import User as UserPydantic
from app.datamodels.user import UserSignUp, UserModify
from app.database.dataschemas.user import User as UserDb
# Team Models
from app.datamodels.team import *
from app.database.dataschemas.team import Team as TeamDb
from app.database.dataschemas.team import Team_Member as Team_MemberDb
# Project Models
from app.datamodels.project import *
from app.database.dataschemas.project import Project as ProjectDb
# Task Models
from app.datamodels.tasks import Task as TaskPydantic
from app.datamodels.tasks import TaskCreate, TaskModify, TaskStatus, TaskPriority
from app.database.dataschemas.task import Task as TaskDb

engine = create_engine(
    url = DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo = False
)

@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_conn, conn_rec):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()

SessionLocal = sessionmaker(autoflush=False, autocommit=False, bind=engine)


def getDb():
    """Gives the local database session for any database task
    Used mostly as a dependency to inject the database for all required queries

    Returns:
        yields local database session 
        which should be closed later by calling the function again using next()
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

##################################
# Users
##################################

def getUserById(db:Session, user_id:str):
    """Gives Datamodels.user.User from database matching given user id

    Args:
        db : Database Session
        user_id: User Id to be searched
    
    Returns:
        Datamodels.user.User of the user in database 
    """
    stmt = select(UserDb).where(UserDb.user_id == user_id)
    userDb = db.scalar(stmt)
    if not userDb:
        return None

    user = UserPydantic.model_validate(userDb)

    return user

def getUserByName(db:Session, username:str):
    """Gives Datamodels.user.User from database matching given username

    Args:
        db : Database Session
        username: Username to be searched
    
    Returns:
        Datamodels.user.User of the user in database 
    """
    stmt = select(UserDb).where(UserDb.username == username)
    userDb = db.scalar(stmt)
    if not userDb:
        return None

    user = UserPydantic.model_validate(userDb)

    return user

def getUserHashedPassword(db:Session, userId:str):
    """Returns Hashed password of the user stored in database
    
    Args:
        db : Database Session
        userId : User Id of the user whose password needs to be checked

    Returns:
        Hashed Password as a string
    """

    stmt = select(UserDb.hashed_password).where(UserDb.user_id==userId)
    hashedPassword = db.scalar(stmt)

    return hashedPassword

def changeUserPassword(db:Session, userId:str, newPassword:str):
    stmt = (update(UserDb)
        .where(UserDb.user_id==userId)
        .values(hashed_password = hashPassword(newPassword)))
    db.execute(stmt)
    db.commit()

def getUsers(
    db:Session, 
    username :str|None,
    email : str|None,
    fullname : str|None,
    n : int
    ):
    """Returns a list of User models applying given filters
    
    Args:
        db: Database Session,
        username : filter based on username
        email : filter based on email
        fullname : filter based on fullname
        n : Max numbers of rows to return

    Returns:
        List of Datamodels.user.User models after applying given filters and None if nothing was found
    """
    
    stmt = select(UserDb)

    if username:
        stmt = stmt.where(UserDb.username.ilike(f"{username}%"))
    if email:
        stmt = stmt.where(UserDb.email.ilike(f"{email}%"))
    if fullname:
        stmt = stmt.where(UserDb.fullname.ilike(f"{fullname}%"))

    users = db.scalars(stmt.limit(n)).all()

    return [UserPydantic.model_validate(user) for user in users]
    

def createUser(db:Session, user:UserSignUp):
    """Creates new account for user in database
    
    Checking that user does not exist has ot be done before

    Args:
        db : Database Session
        user : UserSignUp model containing all details of the user along with password

    Returns:
        Datamodels.user.User model form of the user if created successfully
    """ 

    
    insertValues = user.model_dump(exclude=["password"])
    insertValues["hashed_password"] = hashPassword(user.password) # Hash the password and store
    insertValues["created_at"] = datetime.now(timezone.utc)

    try:
        stmt = insert(UserDb).values(**insertValues)

        db.execute(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return UserPydantic(**insertValues)

def modifyUser(db:Session, currentUser:UserPydantic, modifiedUser:UserModify):
    """Modify given user details
    
    Args:
        db : Database Session
        currentUser : User model containing user_id on which update happens
        modifiedUser : UserModify containing the fields to update and None if they are not to be modified
        
    Returns:
        Datamodels.user.User model containing updated user
    """

    updateValues =  modifiedUser.model_dump(exclude_none=True)
    if not updateValues:
        return currentUser

    try:
        stmt = (update(UserDb).where(UserDb.user_id == currentUser.user_id)
                .values(**updateValues).returning(UserDb))
        updatedUser = db.scalar(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return UserPydantic.model_validate(updatedUser)

def disableUser(db:Session, currentUser:UserPydantic,):
    """Disable given user
    
    Args:
        db : Database Session
        currentUser : User model containing user_id which has to be disabled
    """
    stmt = (update(UserDb).where(UserDb.user_id == currentUser.user_id)
                .values({"disabled":True}).returning(UserDb))
    db.scalar(stmt)
    db.commit()

##################################
# Teams
##################################

    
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


##################################
# Projects
##################################

def getProjectBySlug(db:Session, projectSlug:str):
    """Gives Project from database matching given slug

    Args:
        db : Database Session
        projectSlug: Unique Project Slug to be searched
    
    Returns:
        ProjectRead model of the project in database 
    """
    stmt = select(ProjectDb).where(ProjectDb.slug == projectSlug)
    projectDb = db.scalar(stmt)
    if not projectDb:
        return None

    project = ProjectRead.model_validate(projectDb)

    return project

def getProjectById(db:Session, projectId:str):
    """Gives Project from database matching given id

    Args:
        db : Database Session
        projectId: Id in the database of the Project to be searched
    
    Returns:
        ProjectRead model of the project in database 
    """
    stmt = select(ProjectDb).where(ProjectDb.project_id == projectId)
    projectDb = db.scalar(stmt)
    if not projectDb:
        return None

    project = ProjectRead.model_validate(projectDb)

    return project

def getProjectIds(
    db:Session,
    limit:int,
    userId:str|None = None,
    teamId:str|None = None,
    private:bool|None = None,
):
    """Function to get Project ids of project belonging to either given team or user
    Only one of userId or teamId should be defined not both

    Args:
        private: Filter based on if project is private or public
        db: Database Session
        limit: Limit on number of ids to return
        userId: userId of user who owns the projects
        teamId: teamId of team who own the projects

    Returns:
        list[str] containing project ids of project owned by given user or team

    Raises:
        ValueError: if both userId and teamId is defined or not defined
    """
    stmt = (select(ProjectDb.project_id).limit(limit))

    if userId and teamId:
        raise ValueError
    elif userId:
        stmt = stmt.where(ProjectDb.owner_user_id==userId)
    elif teamId:
        stmt = stmt.where(ProjectDb.owner_team_id==teamId)
    else:
        raise ValueError

    if private is not None:
        stmt = stmt.where(ProjectDb.is_private==private)

    projectIds = db.scalars(stmt).all()

    return list(projectIds)

 
def createProject(db:Session, project:ProjectCreate):
    """Creates a new project row in the database
 
    Checking that the slug is free is done before, but a clash that happens
    in between is still caught by the unique slug column.
 
    Args:
        db : Database Session
        project : ProjectCreate model with name, description, is_private
 
    Returns:
        ProjectRead model of the created project
 
    Raises:
        IntegrityError : if the slug is already taken (session is rolled back first)
    """
    now = datetime.now(timezone.utc)
 
    insertValues = project.model_dump()
    insertValues["created_at"] = now
    insertValues["updated_at"] = now
 
    try:
        stmt = insert(ProjectDb).values(**insertValues).returning(ProjectDb)
        createdProject = db.scalar(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise
 
    return ProjectRead.model_validate(createdProject)
 
 
def modifyProject(db:Session, currentProjectSlug:str, modifiedProject:ProjectUpdate):
    """Modify given project details
 
    Args:
        db : Database Session
        currentProjectSlug : slug of project to be modified
        modifiedProject : ProjectModify containing the fields to update, None if not to be changed
 
    Returns:
        ProjectRead model of the updated project

    Raises:
        IntegrityError : If details have conflict with existing data
    """
    updateValues = modifiedProject.model_dump(exclude_none=True)
 
    stmt = (update(ProjectDb).where(ProjectDb.slug == currentProjectSlug)
            .values(**updateValues).returning(ProjectDb))
    try:
        updatedProject = db.scalar(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise
 
    return ProjectRead.model_validate(updatedProject)

def updateProjectUpdateTime(db:Session,projectId:str):
    """Change the updated at time of a project without modifying any other details

    Args:
        db: Database session
        projectId: Project id of project to update
    """
    stmt = (update(ProjectDb).where(ProjectDb.project_id==projectId)
            .values(updated_at=datetime.now(timezone.utc)))

    db.execute(stmt)
    db.commit()

 
def deleteProjectDb(db:Session, projectSlug:str):
    """Deletes the project row from the database\n
    The git repository on disk has to be removed separately.
 
    Args:
        projectSlug: Project slug of Project to delete
        db : Database Session
    """
    stmt = delete(ProjectDb).where(ProjectDb.slug == projectSlug)
    db.execute(stmt)
    db.commit()
 



##################################
# Tasks
##################################


def getTaskById(db: Session, task_id: str):
    """Get given task by id

    Args:
        db: Database session
        task_id: task id of task to get

    Returns:
        Task model of required task, None if it does not exist
    """
    stmt = select(TaskDb).where(TaskDb.task_id == task_id)

    task = db.scalar(stmt)
    return TaskPydantic.model_validate(task) if task is not None else None


def getTasks(
    db: Session,
    limit:int,
    project_id: str | None = None,
    assigned_to: str | None = None,
    created_by : str|None = None,
    status: TaskStatus | None = None,
    priority: TaskPriority | None = None,
):
    """Get list of tasks with filters

    Args:
        limit: Number of tasks to return
        created_by: Filter by id of who created the task
        db: Database session
        project_id: Filter based on project whose tasks are to be returned
        assigned_to: Filter based on id of user assigned to
        status: Filter based on task status
        priority: Filter based on task priority

    Returns:
        list[Task] model with all tasks applying filters
    """
    stmt = select(TaskDb).limit(limit)

    if project_id is not None:
        stmt = stmt.where(TaskDb.project_id == project_id)
    if assigned_to is not None:
        stmt = stmt.where(TaskDb.assigned_to == assigned_to)
    if created_by:
        stmt = stmt.where(TaskDb.created_by==created_by)
    if status is not None:
        stmt = stmt.where(TaskDb.status == status)
    if priority is not None:
        stmt = stmt.where(TaskDb.priority == priority)

    return [
        TaskPydantic.model_validate(task)
        for task in db.scalars(stmt).all()
    ]


def createTask(db: Session, task: TaskCreate, created_by: str):
    """Create task in database

    Args:
        db: Database session
        task: details of task to create
        created_by: user who created task

    Returns:
        Task model of created task

    Raises:
        IntegrityError: If database conflict occurs
    """

    values = task.model_dump()
    now = datetime.now(timezone.utc)
    values.update({
        "created_by": created_by,
        "created_at": now,
        "updated_at": now,
    })

    try:
        task = db.scalar(insert(TaskDb).values(**values).returning(TaskDb))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return TaskPydantic.model_validate(task)


#check modify of others where it does not exist
def modifyTask(db: Session, task_id: str, modifiedTask: TaskModify):
    """Modify a task in database

    Args:
        db: Database session
        task_id: Task id of task to modify
        modifiedTask: New details to apply to task

    Returns:
        Task model of modified task

    Raises:
        IntegrityError: If database conflict occurs
    """

    values = modifiedTask.model_dump(exclude_none=True)

    try:
        task = db.scalar(
            update(TaskDb)
            .where(
                TaskDb.task_id == task_id,
            )
            .values(**values)
            .returning(TaskDb)
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return TaskPydantic.model_validate(task) if task is not None else None


def deleteTask(db: Session, task_id: str):
    """Delete a task from database

    Args:
        db: Database Session
        task_id: Task id of task to delete
    """

    stmt = (
        delete(TaskDb)
        .where(
            TaskDb.task_id == task_id,
        )
    )
    db.scalar(stmt)
    db.commit()

