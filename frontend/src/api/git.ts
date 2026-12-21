import { apiClient } from './client'
import type { GitBranch, GitTreeLayer } from '../types/git'

export async function fetchProjectBranches(projectSlug: string): Promise<GitBranch[]> {
  const { data } = await apiClient.get<GitBranch[]>(
    `/projects/${encodeURIComponent(projectSlug)}/branches`,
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
