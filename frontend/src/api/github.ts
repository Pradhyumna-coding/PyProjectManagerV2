import { apiClient } from './client'
import type {
  GithubConnectResponse,
  GithubRepo,
  GithubRepoAdd,
  GithubRepoSafe,
  GithubUser,
} from '../types/github'
import type { ProjectRead } from '../types/project'

export function isGitHubIntegrationEnabled(): boolean {
  return true
}

export async function getGithubConnectUrl(): Promise<GithubConnectResponse> {
  const { data } = await apiClient.get<GithubConnectResponse>('/github/connect', {
    withCredentials: true,
  })
  return data
}

export async function fetchGithubMe(): Promise<GithubUser> {
  const { data } = await apiClient.get<GithubUser>('/github/me')
  return data
}

export async function disconnectGithub(): Promise<void> {
  await apiClient.delete('/github/disconnect')
}

export async function fetchGithubRepos(params?: {
  linkedOnly?: boolean
  private?: boolean | null
}): Promise<GithubRepo[]> {
  const query: Record<string, boolean> = {}
  if (params?.linkedOnly) {
    query['linked-only'] = true
  }
  if (params?.private === true || params?.private === false) {
    query.private = params.private
  }
  const { data } = await apiClient.get<GithubRepo[]>('/github/repos', { params: query })
  return data
}

export async function fetchGithubRepoById(repoId: number): Promise<GithubRepo> {
  const { data } = await apiClient.get<GithubRepo>(`/github/repos/${repoId}`)
  return data
}

export async function cloneGithubRepo(repoId: number): Promise<ProjectRead> {
  const { data } = await apiClient.post<ProjectRead>(`/github/repos/${repoId}/clone`)
  return data
}

export async function fetchProjectGithubLink(projectSlug: string): Promise<GithubRepoSafe> {
  const { data } = await apiClient.get<GithubRepoSafe>(`/projects/${projectSlug}/github`)
  return data
}

export async function linkGithubRepo(
  projectSlug: string,
  payload: GithubRepoAdd,
): Promise<GithubRepoSafe> {
  const { data } = await apiClient.post<GithubRepoSafe>(`/projects/${projectSlug}/github/link`, payload)
  return data
}

export async function uploadProjectToGithub(
  projectSlug: string,
  isPrivate: boolean,
): Promise<GithubRepoSafe> {
  const { data } = await apiClient.post<GithubRepoSafe>(
    `/projects/${projectSlug}/github/upload`,
    null,
    { params: { private: isPrivate } },
  )
  return data
}

export async function fetchGithubProject(projectSlug: string): Promise<GithubRepoSafe> {
  const { data } = await apiClient.post<GithubRepoSafe>(`/projects/${projectSlug}/github/fetch`)
  return data
}

export async function syncGithubProject(projectSlug: string): Promise<GithubRepoSafe> {
  const { data } = await apiClient.post<GithubRepoSafe>(`/projects/${projectSlug}/github/sync`)
  return data
}

export async function unlinkGithubProject(projectSlug: string): Promise<void> {
  await apiClient.delete(`/projects/${projectSlug}/github`)
}
