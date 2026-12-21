export type TeamRole = 'lead' | 'contributor' | 'reader' | 'default'

export interface TeamInfo {
  team_name: string
  team_id: string
  slug: string
  team_lead_id: string
  description: string
  created_at: string
  created_by: string
}

export interface TeamCreate {
  team_id?: string
  team_name: string
  slug: string
  description: string
}

export interface TeamUpdate {
  team_name?: string
  description?: string
}

export interface TeamMembersAdd {
  id?: string
  user_id: string
  role: TeamRole
}

export interface TeamMembersInfo {
  id: string
  team_id: string
  user_id: string
  role: TeamRole
  joined_at: string
}

export interface TeamMemberUpdate {
  role: TeamRole
}
