from datetime import datetime, timezone

from sqlalchemy import select, insert, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.dataschemas.project import Project as ProjectDb
from app.datamodels.project import ProjectRead, ProjectCreate, ProjectUpdate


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
