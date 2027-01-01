import { apiClient } from './client'
import type { GitBranch, GitCommit, GitCommitGraph, GitTreeLayer } from '../types/git'

export async function fetchProjectBranches(projectSlug: string): Promise<GitBranch[]> {
  const { data } = await apiClient.get<GitBranch[]>(
    `/projects/${encodeURIComponent(projectSlug)}/branches`,
  )
  return data
}

export async function fetchBranchHead(
  projectSlug: string,
  branch: string,
): Promise<GitCommit> {
  const encodedBranch = branch
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  const { data } = await apiClient.get<GitCommit>(
    `/projects/${encodeURIComponent(projectSlug)}/branches/${encodedBranch}/head`,
  )
  return data
}

export async function fetchCommitGraph(
  projectSlug: string,
  options?: { commit?: string; depth?: number },
): Promise<GitCommitGraph> {
  const { data } = await apiClient.get<GitCommitGraph>(
    `/projects/${encodeURIComponent(projectSlug)}/commits/graph`,
    {
      params: {
        ...(options?.commit ? { commit: options.commit } : {}),
        ...(options?.depth ? { depth: options.depth } : {}),
      },
    },
  )
  return data
}

export async function fetchCommitInfo(
  projectSlug: string,
  commitSha: string,
): Promise<GitCommit> {
  const { data } = await apiClient.get<GitCommit>(
    `/projects/${encodeURIComponent(projectSlug)}/commits/${encodeURIComponent(commitSha)}`,
  )
  return data
}

export async function fetchTreeLayer(
  projectSlug: string,
  folderPath = '',
  options?: { branch?: string; commit?: string },
): Promise<GitTreeLayer> {
  const cleanPath = folderPath.replace(/^\/+|\/+$/g, '')
  const url = cleanPath
    ? `/projects/${encodeURIComponent(projectSlug)}/tree/${cleanPath}`
    : `/projects/${encodeURIComponent(projectSlug)}/tree/`
  const { data } = await apiClient.get<GitTreeLayer>(url, {
    params: {
      ...(options?.branch ? { branch: options.branch } : {}),
      ...(options?.commit ? { commit: options.commit } : {}),
    },
  })
  return data
}

export async function fetchFileBlob(
  projectSlug: string,
  filePath: string,
  options?: { branch?: string; commit?: string },
): Promise<string> {
  const cleanPath = filePath.replace(/^\/+/, '')
  const { data } = await apiClient.get<string>(
    `/projects/${encodeURIComponent(projectSlug)}/tree/file/${cleanPath}`,
    {
      params: {
        ...(options?.branch ? { branch: options.branch } : {}),
        ...(options?.commit ? { commit: options.commit } : {}),
      },
      responseType: 'text',
      transformResponse: [(v) => v],
    },
  )
  return typeof data === 'string' ? data : String(data)
}

export function getCloneUrl(projectSlug: string): string {
  const origin =
    import.meta.env.VITE_GIT_BASE_URL?.toString().trim() ||
    `${window.location.protocol}//${window.location.hostname}:8000`
  return `${origin}/projects/${projectSlug}.git`
}
