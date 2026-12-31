export type GithubConnectionStatus = 'active' | 'revoked' | 'reconnect'

export type GithubSyncStatus = 'up_to_date' | 'syncing' | 'reconnect' | 'resync' | 'diverged'

export interface GithubConnectResponse {
  github_app: string
}

export interface GithubUser {
  connection_id: string
  user_id: string
  github_user_id: number
  github_username: string
  installation_id: number | null
  status: GithubConnectionStatus
  created_at: string
  updated_at: string
}

export interface GithubRepo {
  link_id: string | null
  project_id: string | null
  linked_by: string | null
  github_repo_id: number
  github_repo_name: string
  default_branch: string
  is_private_github: boolean
  sync_status: GithubSyncStatus | null
  github_ahead_count: number | null
  github_behind_count: number | null
  last_synced_commit: string | null
  last_synced_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface GithubRepoSafe {
  link_id: string
  project_id: string
  linked_by: string | null
  github_repo_id: number
  github_repo_name: string
  default_branch: string
  is_private_github: boolean
  sync_status: GithubSyncStatus
  github_ahead_count: number
  github_behind_count: number
  last_synced_commit: string
  last_synced_at: string
  created_at: string
  updated_at: string
}

export interface GithubRepoAdd {
  github_repo_id: number
  link_id?: string
}
