import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueries, useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Globe,
  List,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react'
import axios from 'axios'
import { fetchGithubRepos } from '../../api/github'
import { fetchProjects } from '../../api/projects'
import { fetchProjectTasks } from '../../api/tasks'
import { fetchTeams } from '../../api/teams'
import { AppShell } from '../../components/ide/AppShell'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { Dropdown, type DropdownOption } from '../../components/ui/Dropdown'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useFolders } from '../../hooks/useFolders'
import type { FolderItem, FolderNode } from '../../types/folders'
import type { GithubRepo } from '../../types/github'
import type { ProjectRead } from '../../types/project'
import {
  addFolder,
  collectAllLinkedInternalIds,
  collectUniqueExternalItems,
  countFolderLinks,
  deleteFolder,
  getItemKey,
  isProjectFolderItem,
  removeItemFromFolder,
  renameFolder,
  setItemFolders,
} from '../../utils/folderTree'
import { extractGitHubLabel } from '../../utils/format'
import { formatRelativeTime, formatShortDate } from '../../utils/time'
import { GitHubReposModal } from './GitHubReposModal'
import { LinkToFolderModal } from './LinkToFolderModal'
import { NewFolderModal } from './NewFolderModal'
import { NewProjectModal } from './NewProjectModal'

type SourceFilter = 'all' | 'linked' | 'unlinked'
type ViewMode = 'folders' | 'list'
type VisibilityFilter = 'all' | 'private' | 'public'
type SortField = 'updated' | 'created' | 'name'
type SortDir = 'asc' | 'desc'

const VISIBILITY_FILTER_OPTIONS: DropdownOption<VisibilityFilter>[] = [
  { value: 'all', label: 'All visibility' },
  { value: 'private', label: 'Private', icon: <Lock size={12} style={{ color: 'var(--accent-amber)' }} /> },
  { value: 'public', label: 'Public', icon: <Globe size={12} style={{ color: 'var(--accent-green)' }} /> },
]

const SORT_FIELD_OPTIONS: DropdownOption<SortField>[] = [
  { value: 'updated', label: 'Updated', icon: <Clock size={12} style={{ color: 'var(--text-muted)' }} /> },
  { value: 'created', label: 'Created', icon: <Clock size={12} style={{ color: 'var(--text-muted)' }} /> },
  { value: 'name', label: 'Name' },
]

export function WorkspacePage() {
  const { user } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { tree, saveTree } = useFolders()

  const initialTab = searchParams.get('tab')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SourceFilter>(
    initialTab === 'github' || initialTab === 'linked'
      ? 'linked'
      : initialTab === 'unlinked'
        ? 'unlinked'
        : 'all',
  )
  const [viewMode, setViewMode] = useState<ViewMode>('folders')
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all')
  const [sortField, setSortField] = useState<SortField>('updated')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const [showNewProject, setShowNewProject] = useState(false)
  const [showGithubRepos, setShowGithubRepos] = useState(false)
  const [folderModal, setFolderModal] = useState<
    | { mode: 'create'; parentId: string }
    | { mode: 'rename'; folderId: string; currentName: string }
    | null
  >(null)
  const [linkingItem, setLinkingItem] = useState<FolderItem | null>(null)
  const [confirmUnlink, setConfirmUnlink] = useState<{ folderId: string; item: FolderItem } | null>(null)
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<{ folderId: string; name: string } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)
  const [dragPayload, setDragPayload] = useState<{ item: FolderItem; sourceFolderId?: string } | null>(null)

  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchProjects({ limit: 50 }),
  })

  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: () => fetchTeams({ limit: 50 }),
  })

  const { data: linkedGithubRepos = [] } = useQuery({
    queryKey: ['github-linked-repos'],
    queryFn: () => fetchGithubRepos({ linkedOnly: true }),
    staleTime: 60_000,
    retry: (failureCount, err) => {
      if (axios.isAxiosError(err) && err.response?.status === 401) return false
      return failureCount < 1
    },
  })

  const githubLinkByProjectId = useMemo(() => {
    const map = new Map<string, GithubRepo>()
    linkedGithubRepos.forEach((r) => {
      if (r.project_id) map.set(r.project_id, r)
    })
    return map
  }, [linkedGithubRepos])

  // Fetch task counts per project (lightweight, cached)
  const taskCountQueries = useQueries({
    queries: projects.map((p) => ({
      queryKey: ['project-tasks', p.slug],
      queryFn: () => fetchProjectTasks(p.slug, { limit: 50 }),
      staleTime: 60_000,
    })),
  })

  const taskCountMap = useMemo(() => {
    const map = new Map<string, number>()
    projects.forEach((p, idx) => {
      const list = taskCountQueries[idx]?.data
      if (list) map.set(p.slug, list.length)
    })
    return map
  }, [projects, taskCountQueries])

  const teamById = useMemo(() => {
    const map = new Map<string, string>()
    teams.forEach((t) => map.set(t.team_id, t.slug))
    return map
  }, [teams])

  const projectById = useMemo(() => {
    const map = new Map<string, ProjectRead>()
    projects.forEach((p) => map.set(p.project_id, p))
    return map
  }, [projects])

  const externalItems = useMemo(() => collectUniqueExternalItems(tree.root), [tree.root])
  const linkedInternalIds = useMemo(() => collectAllLinkedInternalIds(tree.root), [tree.root])
  const unfiledProjects = useMemo(
    () => projects.filter((p) => !linkedInternalIds.has(p.project_id)),
    [projects, linkedInternalIds],
  )

  const query = search.trim().toLowerCase()

  const matchesInternal = (p: ProjectRead) => {
    const isLinked = githubLinkByProjectId.has(p.project_id)
    if (filter === 'linked' && !isLinked) return false
    if (filter === 'unlinked' && isLinked) return false
    if (viewMode === 'list') {
      if (visibilityFilter === 'private' && !p.is_private) return false
      if (visibilityFilter === 'public' && p.is_private) return false
    }
    if (!query) return true
    const owner = p.owner_team_id ? teamById.get(p.owner_team_id) ?? '' : user?.username ?? ''
    const ghName = githubLinkByProjectId.get(p.project_id)?.github_repo_name ?? ''
    return (
      p.project_name.toLowerCase().includes(query) ||
      p.slug.toLowerCase().includes(query) ||
      owner.toLowerCase().includes(query) ||
      p.description.toLowerCase().includes(query) ||
      ghName.toLowerCase().includes(query)
    )
  }

  const matchesExternal = (ext: Extract<FolderItem, { type: 'external' }>) => {
    if (filter === 'unlinked') return false
    if (!query) return true
    return (
      ext.project_name.toLowerCase().includes(query) ||
      ext.url.toLowerCase().includes(query)
    )
  }

  const toggleFolder = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSaveLinks = async (item: FolderItem, targetIds: Set<string>) => {
    const next = setItemFolders(tree, item, targetIds)
    await saveTree(next)
    notify(`Updated folder links for "${item.project_name}"`, 'success')
  }

  const handleUnlink = async () => {
    if (!confirmUnlink) return
    setConfirmBusy(true)
    try {
      const next = removeItemFromFolder(tree, confirmUnlink.folderId, getItemKey(confirmUnlink.item))
      await saveTree(next)
      notify(`Removed link to "${confirmUnlink.item.project_name}"`, 'info')
      setConfirmUnlink(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleDeleteFolder = async () => {
    if (!confirmDeleteFolder) return
    setConfirmBusy(true)
    try {
      const next = deleteFolder(tree, confirmDeleteFolder.folderId)
      await saveTree(next)
      notify(`Deleted folder "${confirmDeleteFolder.name}" (projects preserved)`, 'info')
      setConfirmDeleteFolder(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleDragStart = (e: React.DragEvent, item: FolderItem, sourceFolderId?: string) => {
    setDragPayload({ item, sourceFolderId })
    e.dataTransfer.effectAllowed = 'copyMove'
    e.dataTransfer.setData('text/plain', getItemKey(item))
  }

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverFolderId(null)
    if (!dragPayload) return

    const { item, sourceFolderId } = dragPayload
    setDragPayload(null)

    const shouldCopy = e.ctrlKey || e.altKey || !sourceFolderId
    if (sourceFolderId === targetFolderId && !shouldCopy) return

    const key = getItemKey(item)
    const walkAdd = (node: FolderNode): FolderNode => {
      let items = node.items
      if (node.id === sourceFolderId && !shouldCopy) {
        items = items.filter((it) => getItemKey(it) !== key)
      }
      if (node.id === targetFolderId && !items.some((it) => getItemKey(it) === key)) {
        items = [...items, item]
      }
      return { ...node, items, folders: node.folders.map(walkAdd) }
    }

    await saveTree({ root: walkAdd(tree.root) })
    notify(
      shouldCopy ? `Linked "${item.project_name}" to folder` : `Moved "${item.project_name}"`,
      'success',
    )
  }

  const getOwnerLabel = (p: ProjectRead) => {
    if (p.owner_team_id) return teamById.get(p.owner_team_id) ?? 'team'
    return user?.username ?? 'me'
  }

  const renderInternalRow = (p: ProjectRead, depth: number, folderId?: string) => {
    const owner = getOwnerLabel(p)
    const count = taskCountMap.get(p.slug)
    const ghLink = githubLinkByProjectId.get(p.project_id)
    const isGhLinked = Boolean(ghLink)
    const folderItem: FolderItem = {
      type: isGhLinked ? 'github_linked' : 'unlinked',
      project_id: p.project_id,
      project_slug: p.slug,
      project_name: p.project_name,
    }

    return (
      <div
        key={`${folderId ?? 'unfiled'}-${p.project_id}`}
        draggable
        onDragStart={(e) => handleDragStart(e, folderItem, folderId)}
        onDragEnd={() => {
          setDragPayload(null)
          setDragOverFolderId(null)
        }}
        onClick={() => navigate(`/projects/${p.slug}`)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') navigate(`/projects/${p.slug}`)
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          height: 40,
          padding: '0 12px',
          paddingLeft: 14 + depth * 22,
          borderBottom: '1px solid var(--border-subtle)',
          cursor: 'pointer',
          transition: 'background-color 100ms ease',
        }}
        className="ws-row"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 18,
              height: 18,
              color: isGhLinked ? 'var(--text-bright)' : 'var(--text-muted)',
              flexShrink: 0,
            }}
            title={ghLink ? `Linked to ${ghLink.github_repo_name}` : undefined}
          >
            {isGhLinked ? <GitHubIcon size={14} /> : <GitBranch size={14} />}
          </span>
          <span style={{ fontWeight: 500, color: 'var(--text-bright)', whiteSpace: 'nowrap' }}>
            {p.project_name}
          </span>
          <span
            className="muted mono"
            style={{
              fontSize: 12,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {owner}/{p.slug}
          </span>
          <span className="badge">{p.is_private ? 'Private' : 'Public'}</span>
          {ghLink?.sync_status === 'resync' && (
            <span
              className="badge"
              style={{
                color: 'var(--accent-amber)',
                borderColor: 'rgba(210, 153, 34, 0.4)',
                fontSize: 10.5,
              }}
            >
              Out of sync
            </span>
          )}
          {ghLink?.sync_status === 'diverged' && (
            <span
              className="badge"
              style={{
                color: '#eb8484',
                borderColor: 'rgba(235, 132, 132, 0.4)',
                fontSize: 10.5,
              }}
            >
              Diverged
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
          {viewMode === 'list' ? (
            <>
              <span className="muted mono" style={{ fontSize: 11.5 }} title={`Created ${p.created_at}`}>
                Created {formatShortDate(p.created_at)}
              </span>
              <span className="muted mono" style={{ fontSize: 11.5, minWidth: 108, textAlign: 'right' }} title={`Updated ${p.updated_at}`}>
                Updated {formatRelativeTime(p.updated_at)}
              </span>
            </>
          ) : (
            <>
              <span className="muted" style={{ fontSize: 12, minWidth: 56, textAlign: 'right' }}>
                {count !== undefined ? `${count} ${count === 1 ? 'task' : 'tasks'}` : formatRelativeTime(p.updated_at)}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="btn btn-icon btn-sm"
                  title="Link to folders"
                  onClick={() => setLinkingItem(folderItem)}
                >
                  <FolderPlus size={13} />
                </button>
                {folderId && (
                  <button
                    type="button"
                    className="btn btn-icon btn-sm"
                    title="Remove link from this folder"
                    onClick={() => setConfirmUnlink({ folderId, item: folderItem })}
                  >
                    <Unlink size={12} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  const renderExternalRow = (
    ext: Extract<FolderItem, { type: 'external' }>,
    depth: number,
    folderId?: string,
  ) => {
    const label = extractGitHubLabel(ext.url)
    return (
      <div
        key={`${folderId ?? 'ext'}-${ext.id}`}
        draggable
        onDragStart={(e) => handleDragStart(e, ext, folderId)}
        onDragEnd={() => {
          setDragPayload(null)
          setDragOverFolderId(null)
        }}
        onClick={() => window.open(ext.url, '_blank', 'noopener,noreferrer')}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') window.open(ext.url, '_blank', 'noopener,noreferrer')
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          height: 40,
          padding: '0 12px',
          paddingLeft: 14 + depth * 22,
          borderBottom: '1px solid var(--border-subtle)',
          cursor: 'pointer',
          transition: 'background-color 100ms ease',
        }}
        className="ws-row"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 18,
              height: 18,
              color: 'var(--text-bright)',
              flexShrink: 0,
            }}
          >
            <GitHubIcon size={14} />
          </span>
          <span style={{ fontWeight: 500, color: 'var(--text-bright)', whiteSpace: 'nowrap' }}>
            {ext.project_name}
          </span>
          <span
            className="muted mono"
            style={{
              fontSize: 12,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {label}
          </span>
          <ExternalLink size={11} className="muted" />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
          <span className="muted" style={{ fontSize: 12, minWidth: 56, textAlign: 'right' }}>
            GitHub
          </span>
          {viewMode === 'folders' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                title="Link to folders"
                onClick={() => setLinkingItem(ext)}
              >
                <FolderPlus size={13} />
              </button>
              {folderId && (
                <button
                  type="button"
                  className="btn btn-icon btn-sm"
                  title="Remove link from this folder"
                  onClick={() => setConfirmUnlink({ folderId, item: ext })}
                >
                  <Unlink size={12} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  const renderFolderItems = (node: FolderNode, depth: number) => {
    return node.items.map((item) => {
      if (isProjectFolderItem(item)) {
        const proj = projectById.get(item.project_id)
        if (!proj || !matchesInternal(proj)) return null
        return renderInternalRow(proj, depth, node.id)
      }
      if (!matchesExternal(item)) return null
      return renderExternalRow(item, depth, node.id)
    })
  }

  const renderFolderNode = (folder: FolderNode, depth: number) => {
    const isCollapsed = collapsed.has(folder.id)
    const linkCount = countFolderLinks(folder)
    const isDropTarget = dragOverFolderId === folder.id

    return (
      <div
        key={folder.id}
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (dragOverFolderId !== folder.id) setDragOverFolderId(folder.id)
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragOverFolderId((curr) => (curr === folder.id ? null : curr))
        }}
        onDrop={(e) => handleDropOnFolder(e, folder.id)}
      >
        <div
          onClick={() => toggleFolder(folder.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') toggleFolder(folder.id)
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 36,
            padding: '0 12px',
            paddingLeft: 10 + depth * 22,
            background: isDropTarget ? 'var(--bg-active-muted)' : 'rgba(255, 255, 255, 0.018)',
            borderBottom: isDropTarget ? '1px solid var(--accent-blue)' : '1px solid var(--border-subtle)',
            outline: isDropTarget ? '1px solid var(--accent-blue)' : 'none',
            outlineOffset: -1,
            cursor: 'pointer',
            userSelect: 'none',
          }}
          className="ws-row"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            {isCollapsed ? (
              <ChevronRight size={14} className="muted" />
            ) : (
              <ChevronDown size={14} className="muted" />
            )}
            {isCollapsed ? (
              <Folder size={14} className="muted" />
            ) : (
              <FolderOpen size={14} className="muted" />
            )}
            <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{folder.name} /</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="muted mono" style={{ fontSize: 11.5 }}>
              {linkCount} {linkCount === 1 ? 'link' : 'links'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                title="Add subfolder"
                onClick={() => setFolderModal({ mode: 'create', parentId: folder.id })}
              >
                <FolderPlus size={12} />
              </button>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                title="Rename folder"
                onClick={() =>
                  setFolderModal({ mode: 'rename', folderId: folder.id, currentName: folder.name })
                }
              >
                <Pencil size={12} />
              </button>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                title="Delete folder"
                onClick={() => setConfirmDeleteFolder({ folderId: folder.id, name: folder.name })}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        </div>
        {!isCollapsed && (
          <div>
            {renderFolderItems(folder, depth + 1)}
            {folder.folders.map((sub) => renderFolderNode(sub, depth + 1))}
            {folder.items.length === 0 && folder.folders.length === 0 && (
              <div
                className="muted"
                style={{
                  fontSize: 12,
                  padding: '8px 12px',
                  paddingLeft: 14 + (depth + 1) * 22,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                Empty folder — use the link icon on any project to add it here.
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const filteredInternalList = useMemo(() => {
    const base = projects.filter(matchesInternal)
    const dir = sortDir === 'asc' ? 1 : -1
    return [...base].sort((a, b) => {
      if (sortField === 'name') return a.project_name.localeCompare(b.project_name) * dir
      const field = sortField === 'created' ? 'created_at' : 'updated_at'
      return (new Date(a[field]).getTime() - new Date(b[field]).getTime()) * dir
    })
  }, [projects, filter, visibilityFilter, viewMode, query, sortField, sortDir])

  const filteredExternalList = useMemo(() => {
    const base = externalItems.filter(matchesExternal)
    if (sortField === 'name') {
      const dir = sortDir === 'asc' ? 1 : -1
      return [...base].sort((a, b) => a.project_name.localeCompare(b.project_name) * dir)
    }
    return base
  }, [externalItems, filter, query, sortField, sortDir])
  const visibleUnfiled = unfiledProjects.filter(matchesInternal)
  const linkedProjectsCount = useMemo(
    () => projects.filter((p) => githubLinkByProjectId.has(p.project_id)).length,
    [projects, githubLinkByProjectId],
  )
  const unlinkedProjectsCount = projects.length - linkedProjectsCount
  const totalCount = projects.length + externalItems.length

  return (
    <AppShell
      searchValue={search}
      onSearchChange={setSearch}
      statusLeft={<span>PyProjectManager</span>}
      statusRight={
        <span className="mono">
          {linkedProjectsCount} linked · {unlinkedProjectsCount} unlinked
        </span>
      }
    >
      <section className="ide-island ide-island-full" style={{ overflow: 'hidden' }}>
        <style>{`.ws-row:hover { background: var(--bg-surface) !important; }`}</style>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 24px 36px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <div style={{ width: '100%', maxWidth: 960, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Top control strip */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-item ${filter === 'all' ? 'active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  All ({totalCount})
                </button>
                <button
                  type="button"
                  className={`segmented-item ${filter === 'linked' ? 'active' : ''}`}
                  onClick={() => setFilter('linked')}
                >
                  <GitHubIcon size={12} />
                  Linked ({linkedProjectsCount + externalItems.length})
                </button>
                <button
                  type="button"
                  className={`segmented-item ${filter === 'unlinked' ? 'active' : ''}`}
                  onClick={() => setFilter('unlinked')}
                >
                  Not linked ({unlinkedProjectsCount})
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-item ${viewMode === 'folders' ? 'active' : ''}`}
                    onClick={() => setViewMode('folders')}
                    title="Folder tree view"
                    style={{ padding: '0 7px' }}
                  >
                    <Folder size={13} />
                  </button>
                  <button
                    type="button"
                    className={`segmented-item ${viewMode === 'list' ? 'active' : ''}`}
                    onClick={() => setViewMode('list')}
                    title="Flat list view"
                    style={{ padding: '0 7px' }}
                  >
                    <List size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowGithubRepos(true)}
                  title="Browse your connected GitHub repositories"
                >
                  <GitHubIcon size={13} />
                  GitHub Repos
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFolderModal({ mode: 'create', parentId: tree.root.id })}
                  title="Create virtual folder"
                >
                  <FolderPlus size={13} />
                  Folder
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowNewProject(true)}
                >
                  <Plus size={14} />
                  New project
                </button>
              </div>
            </div>

            {/* List view filter & sort strip */}
            {viewMode === 'list' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ width: 140 }}>
                  <Dropdown
                    value={visibilityFilter}
                    options={VISIBILITY_FILTER_OPTIONS}
                    onChange={setVisibilityFilter}
                    size="sm"
                    ariaLabel="Filter by visibility"
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Sort by</span>
                  <div style={{ width: 124 }}>
                    <Dropdown
                      value={sortField}
                      options={SORT_FIELD_OPTIONS}
                      onChange={setSortField}
                      size="sm"
                      align="right"
                      ariaLabel="Sort projects by"
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ height: 26, width: 26, padding: 0 }}
                    title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
                    onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  >
                    {sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
                  </button>
                </div>
              </div>
            )}

            {/* Unified projects & virtual folders container */}
            <div
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--bg-canvas)',
                overflow: 'hidden',
              }}
              onDragOver={(e) => {
                if (viewMode === 'folders') {
                  e.preventDefault()
                }
              }}
              onDrop={(e) => {
                if (viewMode === 'folders' && dragPayload) {
                  handleDropOnFolder(e, tree.root.id)
                }
              }}
            >
              {projectsLoading ? (
                <div className="empty-state">Loading workspace...</div>
              ) : totalCount === 0 && tree.root.folders.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-title">No projects yet</div>
                  <div style={{ maxWidth: 360 }}>
                    Create an internal Git repository or link a GitHub repository, then organize them into virtual folders.
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ marginTop: 6 }}
                    onClick={() => setShowNewProject(true)}
                  >
                    <Plus size={14} />
                    New project
                  </button>
                </div>
              ) : viewMode === 'folders' ? (
                <div>
                  {/* Unfiled internal projects appear at root so nothing is hidden */}
                  {visibleUnfiled.map((p) => renderInternalRow(p, 0))}

                  {/* Explicitly root-linked items (both internal & GitHub) */}
                  {renderFolderItems(tree.root, 0)}

                  {/* Nested virtual folders */}
                  {tree.root.folders.map((folder) => renderFolderNode(folder, 0))}
                </div>
              ) : (
                <div>
                  {filteredInternalList.map((p) => renderInternalRow(p, 0))}
                  {filteredExternalList.map((ext) => renderExternalRow(ext, 0))}
                  {filteredInternalList.length === 0 && filteredExternalList.length === 0 && (
                    <div className="empty-state">No projects match your current filter.</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {showNewProject && (
        <NewProjectModal
          teams={teams}
          tree={tree}
          onSaveTree={saveTree}
          onClose={() => setShowNewProject(false)}
          onCreated={(slug) => navigate(`/projects/${slug}`)}
        />
      )}

      {folderModal?.mode === 'create' && (
        <NewFolderModal
          title="New virtual folder"
          onClose={() => setFolderModal(null)}
          onSubmit={async (name) => {
            await saveTree(addFolder(tree, folderModal.parentId, name))
            notify(`Created folder "${name}"`, 'success')
          }}
        />
      )}

      {folderModal?.mode === 'rename' && (
        <NewFolderModal
          title="Rename folder"
          initialName={folderModal.currentName}
          submitLabel="Rename"
          onClose={() => setFolderModal(null)}
          onSubmit={async (name) => {
            await saveTree(renameFolder(tree, folderModal.folderId, name))
            notify(`Renamed folder to "${name}"`, 'success')
          }}
        />
      )}

      {linkingItem && (
        <LinkToFolderModal
          item={linkingItem}
          tree={tree}
          onSave={(ids) => handleSaveLinks(linkingItem, ids)}
          onClose={() => setLinkingItem(null)}
        />
      )}

      {showGithubRepos && (
        <GitHubReposModal
          projectsById={projectById}
          onAddToFolder={(item) => setLinkingItem(item)}
          onClose={() => setShowGithubRepos(false)}
        />
      )}

      {confirmUnlink && (
        <ConfirmModal
          title="Remove link from folder?"
          description={
            <>
              Remove{' '}
              <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>
                {confirmUnlink.item.project_name}
              </span>{' '}
              from this folder? The underlying project or repository will not be deleted.
            </>
          }
          confirmLabel="Remove link"
          danger
          isPending={confirmBusy}
          onConfirm={handleUnlink}
          onClose={() => setConfirmUnlink(null)}
        />
      )}

      {confirmDeleteFolder && (
        <ConfirmModal
          title="Delete virtual folder?"
          description={
            <>
              Delete folder{' '}
              <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>
                {confirmDeleteFolder.name}
              </span>{' '}
              and any subfolders inside it? Your internal projects will be preserved.
            </>
          }
          confirmLabel="Delete folder"
          danger
          isPending={confirmBusy}
          onConfirm={handleDeleteFolder}
          onClose={() => setConfirmDeleteFolder(null)}
        />
      )}
    </AppShell>
  )
}
