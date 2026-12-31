export type ProjectFolderItemType = 'github_linked' | 'unlinked' | 'internal'

export interface InternalFolderItem {
  type: ProjectFolderItemType
  project_id: string
  project_slug: string
  project_name: string
}

export interface ExternalFolderItem {
  type: 'external'
  id: string
  project_name: string
  url: string
  branch?: string
}

export type FolderItem = InternalFolderItem | ExternalFolderItem

export interface FolderNode {
  id: string
  name: string
  items: FolderItem[]
  folders: FolderNode[]
}

export interface FolderTree {
  root: FolderNode
}
