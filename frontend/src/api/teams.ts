import { apiClient } from './client'
import type {
  TeamCreate,
  TeamInfo,
  TeamMembersAdd,
  TeamMembersInfo,
  TeamMemberUpdate,
  TeamRole,
  TeamUpdate,
} from '../types/team'

export async function fetchTeams(params?: { role?: TeamRole; limit?: number }): Promise<TeamInfo[]> {
  const { data } = await apiClient.get<TeamInfo[]>('/teams', {
    params: { limit: params?.limit ?? 50, ...(params?.role ? { role: params.role } : {}) },
  })
  return data
}

export async function fetchTeam(teamSlug: string): Promise<TeamInfo> {
  const { data } = await apiClient.get<TeamInfo>(`/teams/${encodeURIComponent(teamSlug)}`)
  return data
}

export async function createTeam(payload: TeamCreate): Promise<TeamInfo> {
  const { data } = await apiClient.post<TeamInfo>('/teams/', payload)
  return data
}

export async function updateTeam(teamSlug: string, payload: TeamUpdate): Promise<TeamInfo> {
  const { data } = await apiClient.patch<TeamInfo>(`/teams/${encodeURIComponent(teamSlug)}`, payload)
  return data
}

export async function deleteTeam(teamSlug: string): Promise<void> {
  await apiClient.delete(`/teams/${encodeURIComponent(teamSlug)}`)
}

export async function fetchTeamMembers(teamSlug: string, role?: TeamRole): Promise<TeamMembersInfo[]> {
  const { data } = await apiClient.get<TeamMembersInfo[]>(
    `/teams/${encodeURIComponent(teamSlug)}/members`,
    { params: role ? { role } : undefined },
  )
  return data
}

export async function addTeamMember(teamSlug: string, payload: TeamMembersAdd): Promise<TeamMembersInfo> {
  const { data } = await apiClient.post<TeamMembersInfo>(
    `/teams/${encodeURIComponent(teamSlug)}/members/add`,
    payload,
  )
  return data
}

export async function updateTeamMember(
  teamSlug: string,
  username: string,
  payload: TeamMemberUpdate,
): Promise<void> {
  await apiClient.patch(
    `/teams/${encodeURIComponent(teamSlug)}/members/${encodeURIComponent(username)}`,
    payload,
  )
}
