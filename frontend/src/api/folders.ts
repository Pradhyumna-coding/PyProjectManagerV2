import { apiClient } from './client'
import type { FolderTree } from '../types/folders'

export const EMPTY_FOLDER_TREE: FolderTree = {
  root: {
    id: 'root',
    name: 'Workspace',
    items: [],
    folders: [],
  },
}

export async function fetchUserFolders(userId: string): Promise<FolderTree> {
  const { data } = await apiClient.get<FolderTree>(`/users/${encodeURIComponent(userId)}/folders`)
  if (!data || !data.root) return EMPTY_FOLDER_TREE
  return data
}

export async function saveUserFolders(userId: string, tree: FolderTree): Promise<void> {
  await apiClient.put(`/users/${encodeURIComponent(userId)}/folders`, tree)
}
