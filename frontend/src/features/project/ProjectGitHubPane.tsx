import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  GitBranch,
  Globe,
  Link2,
  Lock,
  RefreshCw,
  Search,
  Unlink,
  Upload,
} from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import {
  fetchGithubProject,
  fetchGithubRepos,
  fetchProjectGithubLink,
  linkGithubRepo,
  syncGithubProject,
  unlinkGithubProject,
  uploadProjectToGithub,
} from '../../api/github'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../context/ToastContext'
import type { GithubRepoSafe, GithubSyncStatus } from '../../types/github'
import type { ProjectRead } from '../../types/project'
import { formatRelativeTime, formatShortDate } from '../../utils/time'

interface ProjectGitHubPaneProps {
  project: ProjectRead
  isLead: boolean
}

function getSyncBadgeStyle(status: GithubSyncStatus): { label: string; color: string; border: string } {
  switch (status) {
    case 'up_to_date':
      return {
        label: 'Up to date',
        color: 'var(--accent-green)',
        border: 'rgba(63, 185, 80, 0.35)',
      }
    case 'resync':
      return {
        label: 'Out of sync',
        color: 'var(--accent-amber)',
        border: 'rgba(210, 153, 34, 0.4)',
      }
    case 'diverged':
      return {
        label: 'Diverged',
        color: '#eb8484',
        border: 'rgba(235, 132, 132, 0.4)',
      }
    case 'syncing':
      return {
        label: 'Syncing',
        color: 'var(--accent-blue)',
        border: 'rgba(88, 166, 255, 0.4)',
      }
    case 'reconnect':
    default:
      return {
        label: 'Reconnect',
        color: '#eb8484',
        border: 'rgba(235, 132, 132, 0.4)',
      }
  }
}

export function ProjectGitHubPane({ project, isLead }: ProjectGitHubPaneProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const [error, setError] = useState<string | null>(null)
  const [uploadPrivate, setUploadPrivate] = useState(project.is_private)
  const [showLinkPicker, setShowLinkPicker] = useState(false)
  const [pickerSearch, setPickerSearch] = useState('')
  const [confirmUnlink, setConfirmUnlink] = useState(false)

  const linkQuery = useQuery({
    queryKey: ['project-github-link', project.slug],
    queryFn: () => fetchProjectGithubLink(project.slug),
    retry: (failureCount, err) => {
      if (axios.isAxiosError(err) && (err.response?.status === 400 || err.response?.status === 403)) {
        return false
      }
      return failureCount < 1
    },
  })

  const isNotLinked =
    linkQuery.isError &&
    axios.isAxiosError(linkQuery.error) &&
    linkQuery.error.response?.status === 400

  const reposPickerQuery = useQuery({
    queryKey: ['github-repos', { private: null, linkedOnly: false }],
    queryFn: () => fetchGithubRepos({ private: null, linkedOnly: false }),
    enabled: showLinkPicker,
    retry: (failureCount, err) => {
      if (axios.isAxiosError(err) && err.response?.status === 401) return false
      return failureCount < 1
    },
  })

  const pickerUnlinked =
    reposPickerQuery.isError &&
    axios.isAxiosError(reposPickerQuery.error) &&
    reposPickerQuery.error.response?.status === 401

  const availableRepos = useMemo(() => {
    const list = (reposPickerQuery.data ?? []).filter((r) => r.link_id == null)
    const q = pickerSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (r) =>
        r.github_repo_name.toLowerCase().includes(q) ||
        r.default_branch.toLowerCase().includes(q),
    )
  }, [reposPickerQuery.data, pickerSearch])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['project-github-link', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['github-linked-repos'] })
    queryClient.invalidateQueries({ queryKey: ['github-repos'] })
    queryClient.invalidateQueries({ queryKey: ['project', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['project-branches', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['branch-head', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['commit-graph', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['repo-tree', project.slug] })
    queryClient.invalidateQueries({ queryKey: ['file-blob', project.slug] })
  }

  const syncMutation = useMutation({
    mutationFn: () => syncGithubProject(project.slug),
    onSuccess: (updated: GithubRepoSafe) => {
      setError(null)
      queryClient.setQueryData(['project-github-link', project.slug], updated)
      invalidateAll()
      if (updated.sync_status === 'diverged') {
        notify('Branches have diverged — fetch updated counts.', 'error')
      } else {
        notify('Synced with GitHub', 'success')
      }
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Could not sync with GitHub')
      setError(msg)
      notify(msg, 'error')
    },
  })

  const fetchMutation = useMutation({
    mutationFn: () => fetchGithubProject(project.slug),
    onSuccess: (updated: GithubRepoSafe) => {
      setError(null)
      queryClient.setQueryData(['project-github-link', project.slug], updated)
      invalidateAll()
      notify('Fetched latest status from GitHub', 'success')
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Could not fetch from GitHub')
      setError(msg)
      notify(msg, 'error')
    },
  })

  const uploadMutation = useMutation({
    mutationFn: () => uploadProjectToGithub(project.slug, uploadPrivate),
    onSuccess: (created: GithubRepoSafe) => {
      setError(null)
      queryClient.setQueryData(['project-github-link', project.slug], created)
      invalidateAll()
      notify(`Uploaded to ${created.github_repo_name}`, 'success')
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Could not upload project to GitHub')
      setError(msg)
      notify(msg, 'error')
    },
  })

  const linkMutation = useMutation({
    mutationFn: (repoId: number) => linkGithubRepo(project.slug, { github_repo_id: repoId }),
    onSuccess: (created: GithubRepoSafe) => {
      setError(null)
      setShowLinkPicker(false)
      setPickerSearch('')
      queryClient.setQueryData(['project-github-link', project.slug], created)
      invalidateAll()
      notify(`Linked to ${created.github_repo_name}`, 'success')
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Could not link repository')
      setError(msg)
      notify(msg, 'error')
    },
  })

  const unlinkMutation = useMutation({
    mutationFn: () => unlinkGithubProject(project.slug),
    onSuccess: () => {
      setConfirmUnlink(false)
      setError(null)
      queryClient.removeQueries({ queryKey: ['project-github-link', project.slug] })
      invalidateAll()
      notify('Unlinked from GitHub', 'info')
    },
    onError: (err) => {
      setConfirmUnlink(false)
      const msg = getApiErrorMessage(err, 'Could not unlink repository')
      setError(msg)
      notify(msg, 'error')
    },
  })

  if (linkQuery.isLoading) {
    return (
      <div className="muted" style={{ padding: 12, fontSize: 12 }}>
        Checking GitHub link...
      </div>
    )
  }

  if (linkQuery.isError && !isNotLinked) {
    return (
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="alert alert-error" style={{ fontSize: 12 }}>
          {getApiErrorMessage(linkQuery.error, 'Could not load GitHub link details.')}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => linkQuery.refetch()}
        >
          <RefreshCw size={12} />
          Retry
        </button>
      </div>
    )
  }

  const link = isNotLinked ? undefined : linkQuery.data

  // Unlinked state
  if (!link) {
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <div className="alert alert-error" style={{ fontSize: 12 }}>{error}</div>}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GitHubIcon size={16} className="muted" />
          <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
            Not linked to GitHub
          </span>
        </div>

        {isLead ? (
          <>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
              Upload this project as a new GitHub repository or connect it to an existing one.
            </div>

            <div className="divider" />

            {/* Upload to GitHub */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="field-label">Upload as new repo</span>
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`segmented-item ${uploadPrivate ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setUploadPrivate(true)}
                >
                  <Lock size={11} />
                  Private
                </button>
                <button
                  type="button"
                  className={`segmented-item ${!uploadPrivate ? 'active' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setUploadPrivate(false)}
                >
                  <Globe size={11} />
                  Public
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={uploadMutation.isPending}
                onClick={() => uploadMutation.mutate()}
              >
                <Upload size={12} />
                {uploadMutation.isPending ? 'Uploading...' : 'Upload to GitHub'}
              </button>
            </div>

            <div className="divider" />

            {/* Link existing repo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="field-label">Link existing repo</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowLinkPicker(true)}
              >
                <Link2 size={12} />
                Choose GitHub repo
              </button>
            </div>
          </>
        ) : (
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
            Only the project lead can link or upload this project to GitHub.
          </div>
        )}

        {showLinkPicker && (
          <Modal
            title="Link existing GitHub repository"
            onClose={() => setShowLinkPicker(false)}
            maxWidth={540}
            footer={
              <button type="button" className="btn btn-secondary" onClick={() => setShowLinkPicker(false)}>
                Cancel
              </button>
            }
          >
            {pickerUnlinked ? (
              <div className="empty-state" style={{ padding: '20px 10px' }}>
                <GitHubIcon size={22} className="muted" />
                <div className="empty-state-title">GitHub is not connected</div>
                <div className="muted" style={{ fontSize: 12, textAlign: 'center' }}>
                  Connect your GitHub account in Settings → Integrations first.
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 6 }}
                  onClick={() => {
                    setShowLinkPicker(false)
                    navigate('/settings?tab=integrations')
                  }}
                >
                  Go to Settings
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={13}
                    className="muted"
                    style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                  <input
                    className="input"
                    placeholder="Filter unlinked repositories..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    style={{ paddingLeft: 28, height: 30, fontSize: 12.5 }}
                  />
                </div>

                <div
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-canvas)',
                    maxHeight: 300,
                    overflowY: 'auto',
                  }}
                >
                  {reposPickerQuery.isLoading ? (
                    <div className="empty-state" style={{ padding: '20px 10px' }}>
                      Loading repositories...
                    </div>
                  ) : availableRepos.length === 0 ? (
                    <div className="empty-state" style={{ padding: '20px 10px' }}>
                      No unlinked GitHub repositories found.
                    </div>
                  ) : (
                    availableRepos.map((r) => (
                      <div
                        key={r.github_repo_id}
                        className="ws-row"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '8px 10px',
                          borderBottom: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <GitHubIcon size={13} className="bright" />
                            <span
                              className="mono"
                              style={{
                                fontSize: 12,
                                color: 'var(--text-bright)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {r.github_repo_name}
                            </span>
                            <span className="badge" style={{ fontSize: 10 }}>
                              {r.is_private_github ? 'Private' : 'Public'}
                            </span>
                          </div>
                          <div className="muted mono" style={{ fontSize: 11, marginTop: 2 }}>
                            {r.default_branch}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={linkMutation.isPending}
                          onClick={() => linkMutation.mutate(r.github_repo_id)}
                        >
                          Link
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </Modal>
        )}
      </div>
    )
  }

  // Linked state
  const badge = getSyncBadgeStyle(link.sync_status)
  const visibilityMismatch = project.is_private !== link.is_private_github
  const repoUrl = `https://github.com/${link.github_repo_name}`
  const shortSha = link.last_synced_commit ? link.last_synced_commit.slice(0, 7) : '—'

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {error && <div className="alert alert-error" style={{ fontSize: 12 }}>{error}</div>}

      {/* Linked repo header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <GitHubIcon size={15} className="bright" />
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mono"
              title={link.github_repo_name}
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-bright)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {link.github_repo_name}
            </a>
          </div>
          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-icon btn-sm"
            title="Open on GitHub"
          >
            <ExternalLink size={12} />
          </a>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            className="badge"
            style={{
              color: badge.color,
              borderColor: badge.border,
              fontSize: 10.5,
            }}
          >
            {badge.label}
          </span>
          {(link.github_ahead_count > 0 || link.github_behind_count > 0) && (
            <span className="muted mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
              {link.github_behind_count > 0 && (
                <span title="Local commits ahead of GitHub" style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                  <ArrowUp size={11} />
                  {link.github_behind_count}
                </span>
              )}
              {link.github_ahead_count > 0 && (
                <span title="GitHub commits ahead of local" style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                  <ArrowDown size={11} />
                  {link.github_ahead_count}
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Sync / Fetch actions */}
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          style={{ flex: 1 }}
          disabled={syncMutation.isPending || fetchMutation.isPending}
          onClick={() => syncMutation.mutate()}
        >
          <RefreshCw size={12} />
          {syncMutation.isPending ? 'Syncing...' : 'Sync'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          title="Fetch status without modifying branches"
          disabled={fetchMutation.isPending || syncMutation.isPending}
          onClick={() => fetchMutation.mutate()}
        >
          <Download size={12} />
          {fetchMutation.isPending ? '...' : 'Fetch'}
        </button>
      </div>

      {link.sync_status === 'diverged' && (
        <div className="alert alert-error" style={{ fontSize: 11.5, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Both local and GitHub have new commits ({link.github_behind_count} local / {link.github_ahead_count} GitHub). Resolve locally via git before syncing.
          </span>
        </div>
      )}

      {visibilityMismatch && (
        <div className="alert" style={{ fontSize: 11.5, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-amber)' }} />
          <span>
            Visibility differs: local is <strong>{project.is_private ? 'Private' : 'Public'}</strong>, GitHub is{' '}
            <strong>{link.is_private_github ? 'Private' : 'Public'}</strong>.
          </span>
        </div>
      )}

      <div className="divider" />

      {/* Metadata */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted">Branch</span>
          <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-bright)' }}>
            <GitBranch size={11} />
            {link.default_branch}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted">GitHub visibility</span>
          <span className="badge" style={{ gap: 4 }}>
            {link.is_private_github ? (
              <Lock size={10} style={{ color: 'var(--accent-amber)' }} />
            ) : (
              <Globe size={10} style={{ color: 'var(--accent-green)' }} />
            )}
            {link.is_private_github ? 'Private' : 'Public'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted">Last commit</span>
          <span className="mono" style={{ color: 'var(--text-bright)' }} title={link.last_synced_commit}>
            {shortSha}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted">Last synced</span>
          <span title={formatShortDate(link.last_synced_at)}>{formatRelativeTime(link.last_synced_at)}</span>
        </div>
      </div>

      {/* Danger Zone — LEAD only */}
      {isLead && (
        <>
          <div className="divider" />
          <div
            style={{
              border: '1px solid rgba(235, 132, 132, 0.35)',
              borderRadius: 'var(--radius-md)',
              padding: 10,
              background: 'rgba(235, 132, 132, 0.05)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: '#eb8484' }}>Danger Zone</div>
            <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.4 }}>
              Removing this link deletes the <span className="mono">github</span> remote from this project. Neither repository is deleted.
            </div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmUnlink(true)}
            >
              <Unlink size={12} />
              Unlink from GitHub
            </button>
          </div>
        </>
      )}

      {confirmUnlink && (
        <ConfirmModal
          title="Unlink from GitHub?"
          description={
            <>
              Remove the link between{' '}
              <strong style={{ color: 'var(--text-bright)' }}>{project.project_name}</strong> and{' '}
              <span className="mono" style={{ color: 'var(--text-bright)' }}>
                {link.github_repo_name}
              </span>
              ? The <span className="mono">github</span> remote will be removed, and neither repository will be deleted.
            </>
          }
          confirmLabel="Unlink"
          danger
          isPending={unlinkMutation.isPending}
          onConfirm={() => unlinkMutation.mutate()}
          onClose={() => setConfirmUnlink(false)}
        />
      )}
    </div>
  )
}
