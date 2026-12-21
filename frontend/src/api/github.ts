/**
 * Future boundary for GitHub OAuth / PAT integration.
 *
 * Right now GitHub repositories are linked as `type: "external"` items inside
 * each user's `folders.json` via GET/PUT /users/{user_id}/folders.
 * Once the backend adds GitHub integration endpoints, wire them here.
 */

export interface GitHubRepoSummary {
  id: string
  full_name: string
  name: string
  html_url: string
  default_branch: string
  private: boolean
  updated_at: string
}

export function isGitHubIntegrationEnabled(): boolean {
  return false
}
