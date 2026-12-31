import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { GitBranch, Globe, Lock, Trash2 } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { deleteProject, updateProject } from '../../api/projects'
import { Dropdown } from '../../components/ui/Dropdown'
import { useToast } from '../../context/ToastContext'
import type { GitBranch as GitBranchModel } from '../../types/git'
import type { ProjectRead } from '../../types/project'
import { formatShortDate } from '../../utils/time'

interface ProjectInfoPaneProps {
  project: ProjectRead
  ownerLabel: string
  mode: 'info' | 'settings'
  branches: GitBranchModel[]
}

export function ProjectInfoPane({ project, ownerLabel, mode, branches }: ProjectInfoPaneProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const [name, setName] = useState(project.project_name)
  const [description, setDescription] = useState(project.description)
  const [pendingBranch, setPendingBranch] = useState(project.default_branch)
  const [confirmBranch, setConfirmBranch] = useState(false)
  const [confirmVisibility, setConfirmVisibility] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ownerPayload = {
    ...(project.owner_user_id ? { owner_user_id: project.owner_user_id } : {}),
    ...(project.owner_team_id ? { owner_team_id: project.owner_team_id } : {}),
  }

  const updateMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateProject>[1]) =>
      updateProject(project.slug, { ...payload, ...ownerPayload }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['project', project.slug], updated)
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      setConfirmBranch(false)
      setConfirmVisibility(false)
      setError(null)
      notify('Project updated', 'success')
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not update project')),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteProject(project.slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      notify(`Deleted "${project.project_name}"`, 'info')
      navigate('/', { replace: true })
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not delete project')),
  })

  if (mode === 'info') {
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-bright)' }}>
            {project.project_name}
          </div>
          <div className="mono muted" style={{ fontSize: 11.5, marginTop: 2 }}>
            {ownerLabel}/{project.slug}
          </div>
        </div>

        <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
          {project.description}
        </div>

        <div className="divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">Visibility</span>
            <span className="badge" style={{ gap: 4 }}>
              {project.is_private ? (
                <Lock size={10} style={{ color: 'var(--accent-amber)' }} />
              ) : (
                <Globe size={10} style={{ color: 'var(--accent-green)' }} />
              )}
              {project.is_private ? 'Private' : 'Public'}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">Default branch</span>
            <span className="mono" style={{ color: 'var(--text-bright)' }}>{project.default_branch}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">Owner</span>
            <span className="mono" style={{ color: 'var(--text-bright)' }}>{ownerLabel}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">Created</span>
            <span>{formatShortDate(project.created_at)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">Updated</span>
            <span>{formatShortDate(project.updated_at)}</span>
          </div>
        </div>

        <div className="field-hint" style={{ marginTop: 4 }}>
          Read-only view. Open <strong>Project Settings</strong> (gear icon at bottom-left) to edit details or danger zone actions.
        </div>
      </div>
    )
  }

  const localBranches = branches.filter((b) => b.is_local)
  const branchOptions = localBranches.map((b) => ({
    value: b.branch_name,
    label: b.branch_name,
    icon: <GitBranch size={12} style={{ color: 'var(--text-muted)' }} />,
  }))

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {error && <div className="alert alert-error">{error}</div>}

      <label className="field">
        <span className="field-label">Project name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <label className="field">
        <span className="field-label">Slug</span>
        <input className="input mono" value={project.slug} disabled />
      </label>

      <label className="field">
        <span className="field-label">Description</span>
        <textarea
          className="textarea"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() =>
          updateMutation.mutate({
            project_name: name.trim(),
            description: description.trim(),
          })
        }
        disabled={updateMutation.isPending}
      >
        Save details
      </button>

      {/* Default branch change with confirmation */}
      {localBranches.length > 0 && (
        <>
          <div className="divider" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span className="field-label">Default branch</span>
            <Dropdown
              value={pendingBranch}
              options={branchOptions}
              size="sm"
              onChange={(val) => {
                setPendingBranch(val)
                setConfirmBranch(val !== project.default_branch)
              }}
              ariaLabel="Default branch"
            />
            {confirmBranch && (
              <div className="alert" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                <span>
                  Change default branch from <strong className="mono">{project.default_branch}</strong> to{' '}
                  <strong className="mono">{pendingBranch}</strong>?
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ default_branch: pendingBranch })}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setPendingBranch(project.default_branch)
                      setConfirmBranch(false)
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Danger Zone: Visibility toggle + Delete */}
      <div className="divider" style={{ marginTop: 4 }} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          padding: 10,
          borderRadius: 'var(--radius-md)',
          border: '1px solid rgba(219, 92, 92, 0.3)',
          background: 'rgba(219, 92, 92, 0.05)',
        }}
      >
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#eb8484' }}>Danger zone</div>

        {/* Visibility change with confirmation */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
            Visibility: <strong>{project.is_private ? 'Private' : 'Public'}</strong>
          </div>
          {!confirmVisibility ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirmVisibility(true)}
            >
              {project.is_private ? <Globe size={12} /> : <Lock size={12} />}
              Make {project.is_private ? 'Public' : 'Private'}
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, color: '#f29a9a' }}>
                Are you sure you want to make this repository{' '}
                <strong>{project.is_private ? 'public (readable by anyone)' : 'private (restricted to team)'}</strong>?
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ flex: 1 }}
                  disabled={updateMutation.isPending}
                  onClick={() => updateMutation.mutate({ is_private: !project.is_private })}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setConfirmVisibility(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="divider" />

        {/* Delete project */}
        {!confirmDelete ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={12} />
            Delete project
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, color: '#f29a9a' }}>
              This permanently deletes the project and its Git repository.
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                style={{ flex: 1 }}
                onClick={() => deleteMutation.mutate()}
                disabled={deleteMutation.isPending}
              >
                Confirm delete
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
