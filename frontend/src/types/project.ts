export interface ProjectRead {
  project_id: string
  project_name: string
  description: string
  is_private: boolean
  owner_user_id: string | null
  owner_team_id: string | null
  slug: string
  default_branch: string
  created_at: string
  updated_at: string
}

export interface ProjectCreate {
  project_id?: string
  project_name: string
  description: string
  is_private: boolean
  owner_user_id?: string | null
  owner_team_id?: string | null
  slug: string
  default_branch?: string
}

export interface ProjectUpdate {
  project_name?: string
  description?: string
  is_private?: boolean
  owner_user_id?: string | null
  owner_team_id?: string | null
  default_branch?: string
}
