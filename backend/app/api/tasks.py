from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, Path, Query, status
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import (
    DatabaseDependence,
)
from app.api.dependencymanagers.ProjectDependencies import (
    ProjectDependence,
    UserProjectAccessDependence,
)
from app.api.dependencymanagers.UserDependencies import CurrentActiveUserDependence
from app.api.dependencymanagers.TaskDependencies import checkTaskAccessDependence
from app.database.datamanagers.TaskDBManager import (
    getTaskById,
    getTasks,
    createTask,
    modifyTask, deleteTask,
)
from app.database.datamanagers.UserDBManager import getUserByName
from app.datamodels.task import Task, TaskCreate, TaskModify, TaskPriority, TaskStatus

router = APIRouter(tags=["tasks"])


@router.post(
    "/projects/{projectSlug}/tasks/createTask",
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


@router.get("/projects/{projectSlug}/tasks", response_model=list[Task])
def getProjectTasks(
    project: ProjectDependence,
    accessLevel: UserProjectAccessDependence,
    db: DatabaseDependence,
    createdBy: Annotated[str|None, Query(alias="created-by")] = None,
    assignedTo: Annotated[str | None, Query(alias="assigned-to")] = None,
    taskStatus: Annotated[TaskStatus | None, Query(alias="status")] = None,
    priority: Annotated[TaskPriority | None, Query()] = None,
    limit: Annotated[int, Query()] = 20,
):
    """Get list of all tasks for a project with required filters

    Args:
        limit: Number of tasks to return
        createdBy: Filter based on user who created the task
        project: Injected Project details from slug
        accessLevel: Injected Tuple containing if user has access and role
        db: Injected Database Session
        assignedTo: Filter based on user to whom the task was assigned
        taskStatus: Filter to find tasks with given status
        priority: Filter to find tasks with given priority

    Returns:
        list[Task] model of list of tasks of given project with filters

    Raises:
        HTTPException HTTP_404_NOT_FOUND : If assignedTo or createdBy are not found
    """
    assignedUser = createdUser = None
    if assignedTo:
        assignedUser = getUserByName(db, assignedTo)
        if not assignedUser:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )
    if createdBy:
        createdUser = getUserByName(db, createdBy)
        if not createdUser:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )

    return getTasks(
        db,
        limit,
        project_id=project.project_id,
        assigned_to=assignedUser.user_id if assignedUser else None,
        created_by=createdUser.user_id if createdUser else None,
        status=taskStatus,
        priority=priority,
    )

@router.get("/tasks", response_model=list[Task])
def getUserTasks(
    db: DatabaseDependence,
    currentUser : CurrentActiveUserDependence,
    createdOnly : Annotated[str|None, Query(alias="created-only")] = None,
    taskStatus: Annotated[TaskStatus | None, Query(alias="status")] = None,
    priority: Annotated[TaskPriority | None, Query()] = None,
    limit: Annotated[int, Query()] = 20,
):
    """Get all tasks of current user applying given filters
    Filter to get tasks assigned to user or created by user
    or based on its status and priority

    Args:
        limit: Number of tasks to return
        currentUser: Injected Current user
        db: Injected Database
        createdOnly: To Filter based on tasks created by current user
        taskStatus: Filter based on task status
        priority: Filter based on task priority

    Returns:
        list[Task] model applying given filters
    """
    return getTasks(
        db,
        limit,
        assigned_to=currentUser.user_id,
        created_by=currentUser.user_id if createdOnly else None,
        status=taskStatus,
        priority=priority
    )


@router.get("/projects/{projectSlug}/tasks/{taskId}", response_model=Task)
def getProjectTask(
    taskId: Annotated[str, Path(min_length=1, max_length=100)],
    accessLevel: UserProjectAccessDependence,
    db: DatabaseDependence,
):
    """Endpoint to get a task by its id

    Args:
        taskId: task id of task to get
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


@router.patch("/projects/{projectSlug}/tasks/{taskId}", response_model=Task)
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
    "/projects/{projectSlug}/tasks/{taskId}",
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
