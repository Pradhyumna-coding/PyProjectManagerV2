export type TaskStatus = 'not_started' | 'in_progress' | 'completed'
export type TaskPriority = 'high' | 'medium' | 'low'

export interface Task {
  task_id: string
  project_id: string
  title: string
  description: string
  assigned_to: string | null
  created_at: string
  updated_at: string
  created_by: string | null
  priority: TaskPriority
  status: TaskStatus
}

export interface TaskCreate {
  task_id?: string
  project_id: string
  title: string
  description: string
  assigned_to?: string | null
  priority: TaskPriority
  status: TaskStatus
}

export interface TaskModify {
  title?: string
  description?: string
  assigned_to?: string | null
  priority?: TaskPriority
  status?: TaskStatus
}
