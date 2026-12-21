import { apiClient } from './client'
import type { ProjectCreate, ProjectRead, ProjectUpdate } from '../types/project'
import type { TeamRole } from '../types/team'

export interface ProjectListParams {
  private?: boolean
  role?: TeamRole
  ownerType?: 'own' | 'team'
  team?: string
  limit?: number
}

export async function fetchProjects(params?: ProjectListParams): Promise<ProjectRead[]> {
  const query: Record<string, string | number | boolean> = {
    limit: params?.limit ?? 50,
  }
  if (params?.private !== undefined) query.private = params.private
  if (params?.role) query.role = params.role
  if (params?.ownerType) query['owner-type'] = params.ownerType
  if (params?.team) query.team = params.team

  const { data } = await apiClient.get<ProjectRead[]>('/projects/', { params: query })
  return data
}

export async function fetchProject(projectSlug: string): Promise<ProjectRead> {
  const { data } = await apiClient.get<ProjectRead>(`/projects/${encodeURIComponent(projectSlug)}`)
  return data
}

export async function createProject(payload: ProjectCreate): Promise<ProjectRead> {
  const { data } = await apiClient.post<ProjectRead>('/projects/createProject', payload)
  return data
}

export async function updateProject(projectSlug: string, payload: ProjectUpdate): Promise<ProjectRead> {
  const { data } = await apiClient.patch<ProjectRead>(
    `/projects/${encodeURIComponent(projectSlug)}`,
    payload,
  )
  return data
}

export async function deleteProject(projectSlug: string): Promise<void> {
  await apiClient.delete(`/projects/${encodeURIComponent(projectSlug)}`)
}
