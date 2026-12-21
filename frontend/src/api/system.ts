import { apiClient } from './client'

export interface HealthResponse {
  status: string
}

export interface StatsResponse {
  users: number
  teams: number
  projects: number
  tasks: number
  tasks_not_started: number
  tasks_in_progress: number
  tasks_completed: number
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>('/health')
  return data
}

export async function fetchStats(): Promise<StatsResponse> {
  const { data } = await apiClient.get<StatsResponse>('/stats')
  return data
}
