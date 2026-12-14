from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, Path, Query, status
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import (
    CurrentActiveUserDependence,
    DatabaseDependence,
    ProjectDependence,
    UserProjectAccessDependence, checkTaskAccessDependence,
)
from app.database.database import (
    createTask,
    deleteTask,
    getTaskById,
    getTasks,
    modifyTask,
)
from app.datamodels.tasks import Task, TaskCreate, TaskModify, TaskPriority, TaskStatus

router = APIRouter(prefix="/projects/{projectSlug}", tags=["tasks"])


@router.post(
    "/tasks/createTask",
    response_model=Task,
    status_code=status.HTTP_201_CREATED,
)
def createTaskEndpoint(
    project: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    payload: Annotated[TaskCreate, Body()],
    db: DatabaseDependence,
    currentUser: CurrentActiveUserDependence,
):
    """Endpoint to create a task for a project

    Args:
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        payload: New task details
        db: Injected Database Session
        currentUser: Injected Current user from token

    Returns:
        Task Model containing details of crated task

    Raises:
        HTTPException HTTP_403_FORBIDDEN1: If current user is not lead or contributor
        HTTPException HTTP_403_FORBIDDEN2: If assigned user is not part of project
        HTTPException HTTP_409_CONFLICT1: If project id from slug and payload do not match
        HTTPException HTTP_409_CONFLICT2: If database conflict occurs
    """

    # Ensure payload project is same as url
    if payload.project_id != project.project_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Task project_id must match the project in the URL",
        )

    checkTaskAccessDependence(
        db=db,
        accessLevel=accessLevel,
        currentUser=currentUser,
        assigned_to=payload.assigned_to,
        project=project
    )

    try:
        return createTask(db, payload, currentUser.user_id)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Task could not be created because it conflicts with existing data",
        )


@router.get("/tasks", response_model=list[Task])
def getProjectTasks(
    project: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    db: DatabaseDependence,
    assignedTo: Annotated[str | None, Query()] = None,
    taskStatus: Annotated[TaskStatus | None, Query(alias="status")] = None,
    priority: Annotated[TaskPriority | None, Query()] = None,
):
    """Get list of all tasks for a project with required filters

    Args:
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        db: Injected Database Session
        assignedTo: Filter to find tasks which were assigned to user
        taskStatus: Filter to find tasks with given status
        priority: Filter to find tasks with given priority

    Returns:
        list[Task] model of list of tasks of given project with filters
    """
    #TODO: make this more general to get for all projects for a user
    # as this is always True due to dependence and url having 
    return getTasks(
        db,
        project_id=project.project_id,
        assigned_to=assignedTo,
        status=taskStatus,
        priority=priority,
    )


@router.get("/tasks/{taskId}", response_model=Task)
def getProjectTask(
    taskId: Annotated[str, Path(min_length=1, max_length=100)],
    project: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    db: DatabaseDependence,
):
    """Endpoint to get a task by its id

    Args:
        taskId: task id of task to get
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        db: Injected Database Session

    Returns:
        Task model of task required

    Raises:
        HTTPException HTTP_404_NOT_FOUND: If the task does not exist
    """
    task = getTaskById(db, taskId)
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found",
        )
    return task


@router.patch("/tasks/{taskId}", response_model=Task)
def patchProjectTask(
    taskId: Annotated[str, Path(min_length=1, max_length=100)],
    project: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    payload: Annotated[TaskModify, Body()],
    db: DatabaseDependence,
    currentUser: CurrentActiveUserDependence
):
    """Endpoint to modify a task

    Args:
        currentUser: Injected User who sent the request
        taskId: task id of task to modify
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        db: Injected Database Session
        payload: details to modify in task

    Returns:
        Task model of modified task

    Raises:
        HTTPException HTTP_403_FORBIDDEN1: if user is not LEAD or CONTRIBUTOR of project
        HTTPException HTTP_403_FORBIDDEN2: If assigned to is not part of project
        HTTPException HTTP_409_CONFLICT: If database conflict occurred
        HTTPException HTTP_404_NOT_FOUND: If task to modify is not found
    """
    checkTaskAccessDependence(
        db=db,
        accessLevel=accessLevel,
        currentUser=currentUser,
        assigned_to=payload.assigned_to,
        project=project
    )

    try:
        updatedTask = modifyTask(db, taskId, payload)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Database Conflict occurred"
        )

    return updatedTask


@router.delete(
    "/tasks/{taskId}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def deleteProjectTask(
    taskId: Annotated[str, Path(min_length=1, max_length=100)],
    accessLevel: UserProjectAccessDependence,
    db: DatabaseDependence,
):
    """Endpoint to delete a task

    Args:
        taskId: Task id of task to delete
        accessLevel: Injected Tuple containing if user has access and role
        db: Injected Database Session

    Raises:
        HTTPException HTTP_403_FORBIDDEN: if user is not LEAD or CONTRIBUTOR of project
        HTTPException HTTP_404_NOT_FOUND: If task to delete is not found
    """
    checkTaskAccessDependence(
        db=db,
        accessLevel=accessLevel,
        taskId=taskId
    )

    deleteTask(db, taskId)
