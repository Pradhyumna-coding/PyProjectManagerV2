import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Box, Folder, Lock, Globe, User } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { createProject } from '../../api/projects'
import { Dropdown } from '../../components/ui/Dropdown'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import type { FolderTree } from '../../types/folders'
import type { TeamInfo } from '../../types/team'
import { addExternalItem, flattenFolders, genId } from '../../utils/folderTree'
import { makeSlug } from '../../utils/slug'

interface NewProjectModalProps {
  teams: TeamInfo[]
  tree: FolderTree
  onSaveTree: (next: FolderTree) => Promise<void>
  onClose: () => void
  onCreated?: (slug: string) => void
}

export function NewProjectModal({
  teams,
  tree,
  onSaveTree,
  onClose,
  onCreated,
}: NewProjectModalProps) {
  const { user } = useAuth()
  const { notify } = useToast()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'internal' | 'github'>('internal')

  // Internal fields
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [isPrivate, setIsPrivate] = useState(true)
  const [ownerValue, setOwnerValue] = useState('user')

  // External GitHub fields
  const [ghName, setGhName] = useState('')
  const [ghUrl, setGhUrl] = useState('')
  const [targetFolderId, setTargetFolderId] = useState(tree.root.id)

  const [error, setError] = useState<string | null>(null)
  const flatFolders = flattenFolders(tree.root)

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      notify(`Created project "${created.project_name}"`, 'success')
      onCreated?.(created.slug)
      onClose()
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not create project')),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (mode === 'internal') {
      if (!user) return
      const finalSlug = (slugTouched ? slug : makeSlug(name)).trim()
      if (!finalSlug) {
        setError('Please enter a valid project slug.')
        return
      }
      createMutation.mutate({
        project_name: name.trim(),
        slug: finalSlug,
        description: description.trim() || `${name.trim()} repository`,
        is_private: isPrivate,
        owner_user_id: ownerValue === 'user' ? user.user_id : null,
        owner_team_id: ownerValue === 'user' ? null : ownerValue,
      })
      return
    }

    // External GitHub repo link stored in folders.json
    const cleanUrl = ghUrl.trim()
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setError('Enter a valid URL starting with https://')
      return
    }
    const inferredName = ghName.trim() || cleanUrl.split('/').filter(Boolean).pop()?.replace(/\.git$/, '') || 'github-repo'
    const nextTree = addExternalItem(tree, targetFolderId, {
      type: 'external',
      id: genId('gh'),
      project_name: inferredName,
      url: cleanUrl,
    })
    try {
      await onSaveTree(nextTree)
      notify(`Linked "${inferredName}" to workspace`, 'success')
      onClose()
    } catch {
      setError('Could not save folder link.')
    }
  }

  const ownerOptions = [
    {
      value: 'user',
      label: `Personal (${user?.username ?? 'me'})`,
      icon: <User size={12} style={{ color: 'var(--text-muted)' }} />,
    },
    ...teams.map((t) => ({
      value: t.team_id,
      label: `Team: ${t.team_name}`,
      icon: <Box size={12} style={{ color: 'var(--accent-blue)' }} />,
    })),
  ]

  const visibilityOptions = [
    {
      value: 'private',
      label: 'Private',
      icon: <Lock size={12} style={{ color: 'var(--accent-amber)' }} />,
    },
    {
      value: 'public',
      label: 'Public',
      icon: <Globe size={12} style={{ color: 'var(--accent-green)' }} />,
    },
  ]

  const folderOptions = flatFolders.map((f) => ({
    value: f.id,
    label: f.path,
    icon: <Folder size={12} style={{ color: 'var(--text-muted)' }} />,
  }))

  return (
    <Modal
      title={mode === 'internal' ? 'New project' : 'Link GitHub repository'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="new-project-form"
            className="btn btn-primary"
            disabled={createMutation.isPending}
          >
            {mode === 'internal'
              ? createMutation.isPending
                ? 'Creating...'
                : 'Create project'
              : 'Add link'}
          </button>
        </>
      }
    >
      <div className="segmented" style={{ width: 'fit-content' }}>
        <button
          type="button"
          className={`segmented-item ${mode === 'internal' ? 'active' : ''}`}
          onClick={() => {
            setMode('internal')
            setError(null)
          }}
        >
          <Box size={13} />
          Internal repo
        </button>
        <button
          type="button"
          className={`segmented-item ${mode === 'github' ? 'active' : ''}`}
          onClick={() => {
            setMode('github')
            setError(null)
          }}
        >
          <GitHubIcon size={13} />
          GitHub link
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form id="new-project-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {mode === 'internal' ? (
          <>
            <label className="field">
              <span className="field-label">Project name</span>
              <input
                className="input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (!slugTouched) setSlug(makeSlug(e.target.value))
                }}
                placeholder="my-web-app"
                autoFocus
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Slug</span>
              <input
                className="input mono"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setSlug(e.target.value.toLowerCase())
                }}
                placeholder="my-web-app"
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Description</span>
              <textarea
                className="textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of the repository"
                required
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <span className="field-label">Owner</span>
                <Dropdown
                  value={ownerValue}
                  options={ownerOptions}
                  onChange={setOwnerValue}
                  ariaLabel="Project owner"
                />
              </div>
              <div className="field">
                <span className="field-label">Visibility</span>
                <Dropdown
                  value={isPrivate ? 'private' : 'public'}
                  options={visibilityOptions}
                  onChange={(v) => setIsPrivate(v === 'private')}
                  ariaLabel="Project visibility"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <label className="field">
              <span className="field-label">GitHub repository URL</span>
              <input
                className="input mono"
                value={ghUrl}
                onChange={(e) => setGhUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                autoFocus
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Display name (optional)</span>
              <input
                className="input"
                value={ghName}
                onChange={(e) => setGhName(e.target.value)}
                placeholder="awesome-project"
              />
            </label>

            <div className="field">
              <span className="field-label">Initial folder</span>
              <Dropdown
                value={targetFolderId}
                options={folderOptions}
                onChange={setTargetFolderId}
                ariaLabel="Initial folder"
              />
              <span className="field-hint">
                Stored in your workspace folders.json. Drag it onto folders or use the link button to place it in multiple folders.
              </span>
            </div>
          </>
        )}
      </form>
    </Modal>
  )
}
