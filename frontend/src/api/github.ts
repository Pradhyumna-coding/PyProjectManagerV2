import { apiClient } from './client'
import type { GithubConnectResponse, GithubRepo, GithubUser } from '../types/github'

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
