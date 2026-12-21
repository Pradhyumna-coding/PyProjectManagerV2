import { apiClient } from './client'
import type { Task, TaskCreate, TaskModify, TaskPriority, TaskStatus } from '../types/task'

export interface TaskFilterParams {
  status?: TaskStatus
  priority?: TaskPriority
  assignedTo?: string
  createdBy?: string
  createdOnly?: boolean
  limit?: number
}

export async function fetchUserTasks(params?: TaskFilterParams): Promise<Task[]> {
  const query: Record<string, string | number> = {
    limit: params?.limit ?? 50,
  }
  if (params?.status) query.status = params.status
  if (params?.priority) query.priority = params.priority
  if (params?.createdOnly) query['created-only'] = 'true'

  const { data } = await apiClient.get<Task[]>('/tasks', { params: query })
  return data
}

export async function fetchProjectTasks(
  projectSlug: string,
  params?: TaskFilterParams,
): Promise<Task[]> {
  const query: Record<string, string | number> = {
    limit: params?.limit ?? 50,
  }
  if (params?.status) query.status = params.status
  if (params?.priority) query.priority = params.priority
  if (params?.assignedTo) query['assigned-to'] = params.assignedTo
  if (params?.createdBy) query['created-by'] = params.createdBy

  const { data } = await apiClient.get<Task[]>(
    `/projects/${encodeURIComponent(projectSlug)}/tasks`,
    { params: query },
  )
  return data
}

export async function createTask(projectSlug: string, payload: TaskCreate): Promise<Task> {
  const { data } = await apiClient.post<Task>(
    `/projects/${encodeURIComponent(projectSlug)}/tasks/createTask`,
    payload,
  )
  return data
}

export async function updateTask(
  projectSlug: string,
  taskId: string,
  payload: TaskModify,
): Promise<Task> {
  const { data } = await apiClient.patch<Task>(
    `/projects/${encodeURIComponent(projectSlug)}/tasks/${encodeURIComponent(taskId)}`,
    payload,
  )
  return data
}

export async function deleteTask(projectSlug: string, taskId: string): Promise<void> {
  await apiClient.delete(
    `/projects/${encodeURIComponent(projectSlug)}/tasks/${encodeURIComponent(taskId)}`,
  )
}
