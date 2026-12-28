import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import {
  ExternalLink,
  FolderPlus,
  GitBranch,
  Globe,
  Lock,
  RefreshCw,
  Search,
} from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchGithubRepos } from '../../api/github'
import { Dropdown, type DropdownOption } from '../../components/ui/Dropdown'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { Modal } from '../../components/ui/Modal'
import type { FolderItem } from '../../types/folders'
import type { GithubRepo } from '../../types/github'

type RepoVisibility = 'all' | 'private' | 'public'

const VISIBILITY_OPTIONS: DropdownOption<RepoVisibility>[] = [
  { value: 'all', label: 'All visibility' },
  { value: 'private', label: 'Private', icon: <Lock size={12} style={{ color: 'var(--accent-amber)' }} /> },
  { value: 'public', label: 'Public', icon: <Globe size={12} style={{ color: 'var(--accent-green)' }} /> },
]

interface GitHubReposModalProps {
  onAddToFolder: (item: FolderItem) => void
  onClose: () => void
}

export function GitHubReposModal({ onAddToFolder, onClose }: GitHubReposModalProps) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [visibility, setVisibility] = useState<RepoVisibility>('all')
  const [linkedOnly, setLinkedOnly] = useState(false)

  const privateParam = visibility === 'all' ? null : visibility === 'private'

  const reposQuery = useQuery({
    queryKey: ['github-repos', { private: privateParam, linkedOnly }],
    queryFn: () => fetchGithubRepos({ private: privateParam, linkedOnly }),
    retry: (failureCount, err) => {
      if (axios.isAxiosError(err) && err.response?.status === 401) return false
      return failureCount < 1
    },
  })

  const isUnlinked =
    reposQuery.isError &&
    axios.isAxiosError(reposQuery.error) &&
    reposQuery.error.response?.status === 401

  const filteredRepos = useMemo(() => {
    const list = reposQuery.data ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (r) =>
        r.github_repo_name.toLowerCase().includes(q) ||
        r.default_branch.toLowerCase().includes(q),
    )
  }, [reposQuery.data, search])

  const buildExternalItem = (repo: GithubRepo): FolderItem => {
    const parts = repo.github_repo_name.split('/')
    const shortName = parts[parts.length - 1] || repo.github_repo_name
    return {
      type: 'external',
      id: `gh-${repo.github_repo_id}`,
      project_name: shortName,
      url: `https://github.com/${repo.github_repo_name}`,
    }
  }

  return (
    <Modal
      title="GitHub Repositories"
      onClose={onClose}
      maxWidth={680}
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <span className="muted" style={{ fontSize: 12 }}>
            {reposQuery.data ? `${filteredRepos.length} of ${reposQuery.data.length} repos` : ''}
          </span>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      }
    >
      {isUnlinked ? (
        <div className="empty-state" style={{ padding: '28px 12px' }}>
          <GitHubIcon size={24} className="muted" />
          <div className="empty-state-title">GitHub is not connected</div>
          <div className="muted" style={{ maxWidth: 360, fontSize: 12.5, textAlign: 'center' }}>
            Connect your GitHub account in Settings → Integrations to browse your repositories here.
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginTop: 8 }}
            onClick={() => {
              onClose()
              navigate('/settings?tab=integrations')
            }}
          >
            Go to Settings
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Controls bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
              <Search
                size={13}
                className="muted"
                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                className="input"
                placeholder="Filter repositories..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 28, height: 30, fontSize: 12.5 }}
              />
            </div>

            <div style={{ width: 132 }}>
              <Dropdown
                value={visibility}
                options={VISIBILITY_OPTIONS}
                onChange={setVisibility}
                size="sm"
                ariaLabel="Filter repositories by visibility"
              />
            </div>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--text-primary)',
                cursor: 'pointer',
                userSelect: 'none',
                padding: '0 4px',
              }}
            >
              <input
                type="checkbox"
                checked={linkedOnly}
                onChange={(e) => setLinkedOnly(e.target.checked)}
                style={{ accentColor: 'var(--accent-blue)' }}
              />
              Linked only
            </label>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => reposQuery.refetch()}
              disabled={reposQuery.isFetching}
              title="Refresh repositories"
            >
              <RefreshCw size={12} />
              Refresh
            </button>
          </div>

          {/* Repo list */}
          <div
            style={{
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-canvas)',
              maxHeight: 380,
              overflowY: 'auto',
            }}
          >
            {reposQuery.isLoading ? (
              <div className="empty-state" style={{ padding: '28px 12px' }}>
                Loading GitHub repositories...
              </div>
            ) : reposQuery.isError ? (
              <div className="empty-state" style={{ padding: '28px 12px' }}>
                <div className="alert alert-error" style={{ maxWidth: 420 }}>
                  {getApiErrorMessage(reposQuery.error, 'Could not load GitHub repositories.')}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: 8 }}
                  onClick={() => reposQuery.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : filteredRepos.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 12px' }}>
                No repositories match your current filters.
              </div>
            ) : (
              filteredRepos.map((repo) => {
                const isLinked = repo.link_id != null
                const url = `https://github.com/${repo.github_repo_name}`
                return (
                  <div
                    key={repo.github_repo_id}
                    className="ws-row"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <GitHubIcon size={14} className="bright" />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <span
                            className="mono"
                            style={{
                              fontSize: 12.5,
                              fontWeight: 500,
                              color: 'var(--text-bright)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {repo.github_repo_name}
                          </span>
                          <span className="badge">{repo.is_private_github ? 'Private' : 'Public'}</span>
                          {isLinked && (
                            <span
                              className="badge"
                              style={{
                                color: 'var(--accent-green)',
                                borderColor: 'rgba(63, 185, 80, 0.35)',
                              }}
                            >
                              Linked
                            </span>
                          )}
                        </div>
                        <div
                          className="muted mono"
                          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, marginTop: 2 }}
                        >
                          <GitBranch size={11} />
                          {repo.default_branch}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        title="Add to virtual folder"
                        onClick={() => onAddToFolder(buildExternalItem(repo))}
                      >
                        <FolderPlus size={12} />
                        Add
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        title="Open on GitHub"
                        onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                      >
                        <ExternalLink size={13} />
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
