from datetime import datetime, timezone

from sqlalchemy import select, insert, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.dataschemas.task import Task as TaskDb
from app.datamodels.task import (
    Task as TaskPydantic,
    TaskStatus,
    TaskPriority,
    TaskCreate, TaskModify,
)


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


#check modify of others where it does not exist
