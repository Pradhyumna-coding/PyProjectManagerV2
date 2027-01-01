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

export interface GitCommit {
  id: string
  author: string
  committer: string
  commit_time: string
  message: string | null
  parent_ids: string[]
}

export type GitCommitGraph = Record<string, GitCommit>
