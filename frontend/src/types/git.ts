export interface GitBranch {
  branch_name: string
  is_local: boolean
}

export interface GitTreeEntry {
  name: string
  path: string
  type: 'folder' | 'file'
  sha: string
}

export interface GitTreeLayer {
  path: string
  entries: GitTreeLayerEntry[]
}

export type GitTreeLayerEntry = GitTreeEntry
