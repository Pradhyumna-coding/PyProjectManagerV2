import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  Info,
  Search,
  Settings,
  X,
} from 'lucide-react'
import axios from 'axios'
import { getApiErrorMessage } from '../../api/client'
import { fetchFileBlob, fetchProjectBranches, getCloneUrl } from '../../api/git'
import { fetchProject, fetchProjects } from '../../api/projects'
import { fetchTeams, fetchTeamMembers } from '../../api/teams'
import { StatusBar } from '../../components/ide/StatusBar'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useUsersCache } from '../../hooks/useUsersCache'
import type { User } from '../../types/user'
import { formatBytes, truncateFileName } from '../../utils/format'
import { detectLanguage, isMarkdownFile } from '../../utils/language'
import { CodeViewer } from './CodeViewer'
import { CommitsPane } from './CommitsPane'
import { MarkdownPreview } from './MarkdownPreview'
import { ProjectGitHubPane } from './ProjectGitHubPane'
import { ProjectInfoPane } from './ProjectInfoPane'
import { RepoFileTree } from './RepoFileTree'
import { TasksPane } from './TasksPane'

type LeftTab = 'files' | 'github' | 'info' | 'settings'
type RightTab = 'tasks' | 'branches' | 'commits'

export function ProjectWindowPage() {
  const { projectSlug = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()
  const { notify } = useToast()

  const [leftTab, setLeftTab] = useState<LeftTab>('files')
  const [rightTab, setRightTab] = useState<RightTab>('tasks')
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const [cloneOpen, setCloneOpen] = useState(false)

  // Open editor tabs managed purely in React state (not in URL)
  const [openTabs, setOpenTabs] = useState<string[]>([])
  const [pathInput, setPathInput] = useState('')
  const [rawMode, setRawMode] = useState(false)
  const [mdPreview, setMdPreview] = useState(true)

  const switcherRef = useRef<HTMLDivElement>(null)
  const branchRef = useRef<HTMLDivElement>(null)
  const cloneRef = useRef<HTMLDivElement>(null)

  const activeFile = searchParams.get('file') || openTabs[0] || ''
  const selectedBranchParam = searchParams.get('branch') || ''
  const selectedCommitParam = searchParams.get('commit') || ''

  const { data: project, isLoading: projectLoading, error: projectError } = useQuery({
    queryKey: ['project', projectSlug],
    queryFn: () => fetchProject(projectSlug),
    enabled: Boolean(projectSlug),
  })

  const { data: allProjects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchProjects({ limit: 50 }),
  })

  const { data: branches = [] } = useQuery({
    queryKey: ['project-branches', projectSlug],
    queryFn: () => fetchProjectBranches(projectSlug),
    enabled: Boolean(projectSlug),
  })

  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: () => fetchTeams({ limit: 50 }),
  })

  const owningTeam = useMemo(
    () => (project?.owner_team_id ? teams.find((t) => t.team_id === project.owner_team_id) : undefined),
    [project, teams],
  )

  const { data: teamMembers = [] } = useQuery({
    queryKey: ['team-members', owningTeam?.slug],
    queryFn: () => fetchTeamMembers(owningTeam!.slug),
    enabled: Boolean(owningTeam?.slug),
  })

  const memberIds = useMemo(() => teamMembers.map((m) => m.user_id), [teamMembers])
  const memberUsersCache = useUsersCache(memberIds)

  const assignableUsers = useMemo<User[]>(() => {
    const map = new Map<string, User>()
    if (currentUser) map.set(currentUser.user_id, currentUser)
    memberUsersCache.forEach((u, id) => map.set(id, u))
    return Array.from(map.values())
  }, [currentUser, memberUsersCache])

  const userProjectRole = useMemo<'lead' | 'contributor' | 'reader'>(() => {
    if (!project || !currentUser) return 'reader'
    if (project.owner_user_id) {
      return project.owner_user_id === currentUser.user_id ? 'lead' : 'reader'
    }
    const member = teamMembers.find((m) => m.user_id === currentUser.user_id)
    if (member?.role === 'lead') return 'lead'
    if (member?.role === 'contributor') return 'contributor'
    return 'reader'
  }, [project, currentUser, teamMembers])

  const canViewGithubTab = userProjectRole === 'lead' || userProjectRole === 'contributor'

  useEffect(() => {
    if (leftTab === 'github' && !canViewGithubTab) {
      setLeftTab('files')
    }
  }, [leftTab, canViewGithubTab])

  const activeBranch = selectedBranchParam || project?.default_branch || 'main'
  const activeRefKey = selectedCommitParam || activeBranch

  const {
    data: blobContent,
    isLoading: blobLoading,
    error: blobError,
  } = useQuery({
    queryKey: ['file-blob', projectSlug, activeRefKey, activeFile],
    queryFn: () =>
      fetchFileBlob(
        projectSlug,
        activeFile,
        selectedCommitParam ? { commit: selectedCommitParam } : { branch: activeBranch },
      ),
    enabled: Boolean(projectSlug && activeFile),
    retry: false,
  })

  // Reset state when switching projects
  useEffect(() => {
    setOpenTabs([])
    setPathInput('')
    setRawMode(false)
  }, [projectSlug])

  // Sync URL ?file= into in-memory openTabs only when the URL param changes
  const urlFile = searchParams.get('file') || ''
  useEffect(() => {
    if (!urlFile) return
    setOpenTabs((prev) => (prev.includes(urlFile) ? prev : [...prev, urlFile]))
  }, [urlFile])

  // Keyboard shortcuts: Ctrl+B left pane, Alt+T right tasks pane
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setLeftOpen((v) => !v)
      } else if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault()
        setRightOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Close toolbar dropdowns on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (switcherRef.current && !switcherRef.current.contains(target)) setSwitcherOpen(false)
      if (branchRef.current && !branchRef.current.contains(target)) setBranchMenuOpen(false)
      if (cloneRef.current && !cloneRef.current.contains(target)) setCloneOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const openFile = (rawPath: string) => {
    const clean = rawPath.trim().replace(/^\/+/, '')
    if (!clean) return
    setOpenTabs((prev) => (prev.includes(clean) ? prev : [...prev, clean]))
    setRawMode(false)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('file', clean)
    if (selectedBranchParam) nextParams.set('branch', selectedBranchParam)
    if (selectedCommitParam) nextParams.set('commit', selectedCommitParam)
    setSearchParams(nextParams)
  }

  const closeTab = (file: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const nextTabs = openTabs.filter((t) => t !== file)
    setOpenTabs(nextTabs)
    if (activeFile === file) {
      const nextActive = nextTabs[nextTabs.length - 1]
      const nextParams = new URLSearchParams(searchParams)
      if (nextActive) nextParams.set('file', nextActive)
      else nextParams.delete('file')
      setSearchParams(nextParams)
    }
  }

  const selectBranch = (branchName: string) => {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('branch', branchName)
    nextParams.delete('commit')
    setSearchParams(nextParams)
    setBranchMenuOpen(false)
  }

  const selectCommitRef = (sha: string, isHead: boolean) => {
    const nextParams = new URLSearchParams(searchParams)
    if (isHead) {
      nextParams.delete('commit')
    } else {
      nextParams.set('commit', sha)
    }
    setSearchParams(nextParams)
  }

  const cloneUrl = getCloneUrl(projectSlug)
  const cloneCommand = `git clone ${cloneUrl}`

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify(`Copied ${label}`, 'success')
    } catch {
      notify('Could not copy to clipboard', 'error')
    }
  }

  const lineCount = blobContent !== undefined ? blobContent.split(/\r?\n/).length : 0
  const byteSize = blobContent !== undefined ? new Blob([blobContent]).size : 0
  const lang = activeFile ? detectLanguage(activeFile) : null
  const isMd = activeFile ? isMarkdownFile(activeFile) : false
  const isEmptyRepo =
    branches.length === 0 ||
    (blobError && getApiErrorMessage(blobError).toLowerCase().includes('empty'))

  if (projectLoading) {
    return (
      <div className="ide-shell">
        <header className="ide-toolbar">
          <Link to="/" className="brand-link">
            <span className="brand-glyph">Py</span>
            <span>PyProjectManager</span>
          </Link>
        </header>
        <div className="ide-body" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <span className="muted">Loading project...</span>
        </div>
        <StatusBar />
      </div>
    )
  }

  if (projectError || !project) {
    return (
      <div className="ide-shell">
        <header className="ide-toolbar">
          <Link to="/" className="brand-link">
            <span className="brand-glyph">Py</span>
            <span>PyProjectManager</span>
          </Link>
        </header>
        <div className="ide-body" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div className="empty-state">
            <div className="empty-state-title">Project not found or inaccessible</div>
            <div className="muted">{getApiErrorMessage(projectError, 'Check your permissions or slug.')}</div>
            <Link to="/" className="btn btn-primary" style={{ marginTop: 8 }}>
              Back to Workspace
            </Link>
          </div>
        </div>
        <StatusBar />
      </div>
    )
  }

  return (
    <div className="ide-shell">
      {/* Top Project Toolbar */}
      <header className="ide-toolbar">
        <div className="ide-toolbar-left">
          <Link to="/" className="brand-link" title="Back to Projects" style={{ padding: '2px 4px' }}>
            <span className="brand-glyph">Py</span>
          </Link>

          {/* Project switcher */}
          <div className="dropdown-anchor" ref={switcherRef}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ height: 26 }}
              onClick={() => setSwitcherOpen((v) => !v)}
            >
              <span style={{ color: 'var(--text-bright)' }}>{project.project_name}</span>
              <ChevronDown size={13} className="muted" />
            </button>
            {switcherOpen && (
              <div className="dropdown-menu left" style={{ minWidth: 230, maxHeight: 300, overflowY: 'auto' }}>
                {allProjects.map((p) => (
                  <button
                    key={p.project_id}
                    type="button"
                    className={`dropdown-item ${p.slug === project.slug ? 'active' : ''}`}
                    onClick={() => {
                      setSwitcherOpen(false)
                      navigate(`/projects/${p.slug}`)
                    }}
                  >
                    <span className="mono" style={{ fontSize: 12 }}>{p.slug}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Branch selector (shows short SHA when viewing a specific commit) */}
          <div className="dropdown-anchor" ref={branchRef}>
            <button
              type="button"
              className="btn btn-secondary btn-sm mono"
              style={{ height: 26, gap: 6 }}
              title={
                selectedCommitParam
                  ? `Viewing commit ${selectedCommitParam} — click to switch to a branch`
                  : `Branch: ${activeBranch}`
              }
              onClick={() => setBranchMenuOpen((v) => !v)}
            >
              {selectedCommitParam ? (
                <>
                  <GitCommitHorizontal size={12} style={{ color: 'var(--accent-blue)' }} />
                  <span>{selectedCommitParam.slice(0, 7)}</span>
                </>
              ) : (
                <>
                  <GitBranch size={12} style={{ color: 'var(--accent-blue)' }} />
                  <span>{activeBranch}</span>
                </>
              )}
              <ChevronDown size={12} className="muted" />
            </button>
            {branchMenuOpen && (
              <div
                className="dropdown-menu left"
                style={{ minWidth: 196, boxShadow: '0 8px 24px rgba(0,0,0,0.42)', padding: 4 }}
              >
                {branches.length === 0 ? (
                  <div className="muted" style={{ padding: '6px 8px', fontSize: 12 }}>
                    No branches yet
                  </div>
                ) : (
                  branches.map((b) => {
                    const isCurrent = !selectedCommitParam && b.branch_name === activeBranch
                    return (
                      <button
                        key={b.branch_name}
                        type="button"
                        className="dropdown-item mono"
                        style={{
                          justifyContent: 'space-between',
                          fontSize: 12,
                          background: isCurrent ? 'var(--bg-active-muted)' : undefined,
                          color: isCurrent ? 'var(--text-bright)' : 'var(--text-primary)',
                        }}
                        onClick={() => selectBranch(b.branch_name)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <GitBranch
                            size={12}
                            style={{ color: isCurrent ? 'var(--accent-blue)' : 'var(--text-muted)' }}
                          />
                          {b.branch_name}
                        </span>
                        {isCurrent && <Check size={12} style={{ color: 'var(--accent-blue)' }} />}
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>

          <span className="badge">{project.is_private ? 'Private' : 'Public'}</span>
        </div>

        <div className="ide-toolbar-right">
          <div className="dropdown-anchor" ref={cloneRef}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ height: 26 }}
              onClick={() => setCloneOpen((v) => !v)}
            >
              <Copy size={12} />
              Clone
            </button>
            {cloneOpen && (
              <div className="dropdown-menu" style={{ width: 320, padding: 10, gap: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text-bright)' }}>
                  Clone over HTTP
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input mono" readOnly value={cloneUrl} style={{ height: 26, fontSize: 11.5 }} />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ height: 26 }}
                    onClick={() => copyText(cloneCommand, 'clone command')}
                  >
                    Copy
                  </button>
                </div>
                <div className="muted" style={{ fontSize: 11 }}>
                  Use HTTP Basic Auth (your username &amp; password) for private repos or pushing.
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="ide-body">
        {/* Left Tool Window Stripe */}
        <aside className="ide-stripe ide-stripe-left">
          <div className="ide-stripe-group">
            <button
              type="button"
              className={`stripe-btn ${leftOpen && leftTab === 'files' ? 'active' : ''}`}
              title="Files (Ctrl+B)"
              onClick={() => {
                if (leftOpen && leftTab === 'files') setLeftOpen(false)
                else {
                  setLeftTab('files')
                  setLeftOpen(true)
                }
              }}
            >
              <FolderOpen size={16} />
            </button>
            {canViewGithubTab && (
              <button
                type="button"
                className={`stripe-btn ${leftOpen && leftTab === 'github' ? 'active' : ''}`}
                title="GitHub"
                onClick={() => {
                  if (leftOpen && leftTab === 'github') setLeftOpen(false)
                  else {
                    setLeftTab('github')
                    setLeftOpen(true)
                  }
                }}
              >
                <GitHubIcon size={16} />
              </button>
            )}
            <button
              type="button"
              className={`stripe-btn ${leftOpen && leftTab === 'info' ? 'active' : ''}`}
              title="Project Info & Settings"
              onClick={() => {
                if (leftOpen && leftTab === 'info') setLeftOpen(false)
                else {
                  setLeftTab('info')
                  setLeftOpen(true)
                }
              }}
            >
              <Info size={16} />
            </button>
          </div>
          <div className="ide-stripe-group">
            <button
              type="button"
              className={`stripe-btn ${leftOpen && leftTab === 'settings' ? 'active' : ''}`}
              title="Project Settings"
              onClick={() => {
                if (leftOpen && leftTab === 'settings') setLeftOpen(false)
                else {
                  setLeftTab('settings')
                  setLeftOpen(true)
                }
              }}
            >
              <Settings size={16} />
            </button>
          </div>
        </aside>

        {/* Main 3-Pane Islands */}
        <div className="ide-workspace with-right-stripe">
          {/* Left Tool Window */}
          {leftOpen && (
            <aside
              className="ide-island"
              style={{
                width: 248,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  height: 38,
                  padding: '0 12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: 'var(--text-bright)',
                  flexShrink: 0,
                }}
              >
                <span>
                  {leftTab === 'files'
                    ? 'Files'
                    : leftTab === 'github'
                      ? 'GitHub'
                      : leftTab === 'info'
                        ? 'Project Info'
                        : 'Project Settings'}
                </span>
              </div>

              {leftTab === 'files' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      openFile(pathInput)
                      setPathInput('')
                    }}
                    style={{ padding: 8, borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <div className="toolbar-search" style={{ height: 28, background: 'var(--bg-canvas)' }}>
                      <Search size={12} />
                      <input
                        className="mono"
                        value={pathInput}
                        onChange={(e) => setPathInput(e.target.value)}
                        placeholder="Open path (e.g. README.md)"
                        style={{ fontSize: 11.5 }}
                      />
                    </div>
                  </form>

                  <div style={{ flex: 1, overflowY: 'auto', padding: '6px 4px' }}>
                    <RepoFileTree
                      key={projectSlug}
                      projectSlug={projectSlug}
                      branch={activeBranch}
                      commit={selectedCommitParam || undefined}
                      activeFile={activeFile}
                      onSelectFile={openFile}
                    />
                  </div>
                </div>
              )}

              {leftTab === 'github' && canViewGithubTab && (
                <ProjectGitHubPane
                  project={project}
                  isLead={userProjectRole === 'lead'}
                />
              )}

              {(leftTab === 'info' || leftTab === 'settings') && (
                <ProjectInfoPane
                  project={project}
                  ownerLabel={owningTeam?.slug ?? currentUser?.username ?? 'owner'}
                  mode={leftTab}
                  branches={branches}
                />
              )}
            </aside>
          )}

          {/* Center Editor Island */}
          <section className="ide-island ide-island-full">
            {/* Multi-tab bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                height: 38,
                background: 'var(--bg-canvas)',
                borderBottom: '1px solid var(--border-subtle)',
                overflowX: 'auto',
                flexShrink: 0,
              }}
            >
              {openTabs.map((tab) => {
                const isActive = tab === activeFile
                const fullName = tab.split('/').pop() || tab
                const label = truncateFileName(fullName, 22)
                return (
                  <div
                    key={tab}
                    onClick={() => openFile(tab)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') openFile(tab)
                    }}
                    title={tab}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '0 10px 0 12px',
                      height: '100%',
                      fontSize: 12,
                      cursor: 'pointer',
                      borderRight: '1px solid var(--border-subtle)',
                      borderBottom: isActive ? '2px solid var(--accent-blue)' : '2px solid transparent',
                      background: isActive ? 'var(--bg-island)' : 'transparent',
                      color: isActive ? 'var(--text-bright)' : 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span className="mono">{label}</span>
                    <button
                      type="button"
                      onClick={(e) => closeTab(tab, e)}
                      aria-label={`Close ${label}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 16,
                        height: 16,
                        borderRadius: 3,
                        color: 'var(--text-muted)',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Active File View */}
            {!activeFile ? (
              <div style={{ flex: 1, overflowY: 'auto', padding: '32px 28px', display: 'flex', justifyContent: 'center' }}>
                <div style={{ width: '100%', maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <h2 style={{ margin: '0 0 6px', fontSize: 16, color: 'var(--text-bright)', fontWeight: 600 }}>
                      {project.project_name}
                    </h2>
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      {project.description}
                    </p>
                  </div>

                  {isEmptyRepo ? (
                    <div
                      style={{
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        padding: '14px 16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-bright)' }}>
                        Repository is empty — push your first commit
                      </div>
                      <pre
                        className="mono"
                        style={{
                          margin: 0,
                          fontSize: 12,
                          lineHeight: 1.65,
                          color: 'var(--text-primary)',
                          overflowX: 'auto',
                        }}
                      >
{`git init -b ${project.default_branch}
git add .
git commit -m "Initial commit"
git remote add origin ${cloneUrl}
git push -u origin ${project.default_branch}`}
                      </pre>
                    </div>
                  ) : (
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      Open a file from the left <strong>Files</strong> pane to browse code with syntax highlighting.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                {/* Breadcrumb */}
                <div
                  className="mono muted"
                  title={activeFile}
                  style={{
                    padding: '6px 14px',
                    fontSize: 11.5,
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--bg-island)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activeFile.split('/').join(' / ')}
                </div>

                {/* File action bar */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    height: 32,
                    padding: '0 10px 0 14px',
                    background: 'var(--bg-canvas)',
                    borderBottom: '1px solid var(--border-subtle)',
                    flexShrink: 0,
                  }}
                >
                  <span className="mono muted" style={{ fontSize: 11.5 }}>
                    {blobContent !== undefined ? `${lineCount} lines · ${formatBytes(byteSize)}` : ''}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {isMd && (
                      <button
                        type="button"
                        className={`btn btn-sm ${mdPreview ? 'btn-secondary' : 'btn-ghost'}`}
                        style={{ height: 22 }}
                        onClick={() => {
                          setRawMode(false)
                          setMdPreview((v) => !v)
                        }}
                      >
                        {mdPreview ? 'Source' : 'Preview'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ height: 22 }}
                      disabled
                      title="Blame will be enabled once commit history endpoints are added"
                    >
                      Blame
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${rawMode ? 'btn-secondary' : 'btn-ghost'}`}
                      style={{ height: 22 }}
                      onClick={() => {
                        setMdPreview(false)
                        setRawMode((v) => !v)
                      }}
                    >
                      Raw
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ height: 22 }}
                      disabled={blobContent === undefined}
                      onClick={() => blobContent !== undefined && copyText(blobContent, activeFile)}
                    >
                      Copy
                    </button>
                  </div>
                </div>

                {/* Code / Markdown Body */}
                <div style={{ flex: 1, overflow: 'auto', background: 'var(--bg-island)' }}>
                  {blobLoading ? (
                    <div className="muted" style={{ padding: 20, fontSize: 12.5 }}>
                      Loading {activeFile}...
                    </div>
                  ) : blobError ? (
                    <div className="empty-state">
                      <div className="empty-state-title">
                        {axios.isAxiosError(blobError) &&
                        blobError.response?.status === 404 &&
                        !getApiErrorMessage(blobError).toLowerCase().includes('empty')
                          ? 'File does not exist'
                          : 'Could not load file'}
                      </div>
                      <div className="muted mono" style={{ fontSize: 12 }}>
                        {axios.isAxiosError(blobError) &&
                        blobError.response?.status === 404 &&
                        !getApiErrorMessage(blobError).toLowerCase().includes('empty')
                          ? `${activeFile} was not found at ${selectedCommitParam ? `commit "${selectedCommitParam.slice(0, 7)}"` : `branch "${activeBranch}"`}.`
                          : getApiErrorMessage(blobError, 'File not found')}
                      </div>
                    </div>
                  ) : blobContent !== undefined ? (
                    isMd && mdPreview && !rawMode ? (
                      <MarkdownPreview content={blobContent} />
                    ) : (
                      <CodeViewer content={blobContent} filePath={activeFile} rawMode={rawMode} />
                    )
                  ) : null}
                </div>
              </div>
            )}
          </section>

          {/* Right Tool Window Island */}
          {rightOpen && rightTab === 'tasks' && (
            <TasksPane
              projectId={project.project_id}
              projectSlug={project.slug}
              assignableUsers={assignableUsers}
            />
          )}

          {rightOpen && (rightTab === 'branches' || rightTab === 'commits') && (
            <aside
              className="ide-island"
              style={{
                width: 312,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  height: 38,
                  padding: '0 12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: 'var(--text-bright)',
                  flexShrink: 0,
                }}
              >
                <span>{rightTab === 'branches' ? 'Branches' : 'Commits'}</span>
              </div>

              {rightTab === 'branches' && (
                <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {branches.length === 0 ? (
                    <div className="muted" style={{ padding: 10, fontSize: 12 }}>
                      No branches yet. Push your first commit to initialize <span className="mono">{project.default_branch}</span>.
                    </div>
                  ) : (
                    branches.map((b) => {
                      const isCurrent = !selectedCommitParam && b.branch_name === activeBranch
                      return (
                        <button
                          key={b.branch_name}
                          type="button"
                          onClick={() => selectBranch(b.branch_name)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            height: 30,
                            padding: '0 9px',
                            borderRadius: 'var(--radius-sm)',
                            background: isCurrent ? 'var(--bg-active)' : 'transparent',
                            color: isCurrent ? 'var(--text-bright)' : 'var(--text-primary)',
                          }}
                        >
                          <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                            <GitBranch size={13} />
                            {b.branch_name}
                          </span>
                          {b.branch_name === project.default_branch ? (
                            <span className="badge" style={{ fontSize: 10 }}>default</span>
                          ) : !b.is_local ? (
                            <span className="badge" style={{ fontSize: 10 }}>remote</span>
                          ) : null}
                        </button>
                      )
                    })
                  )}
                </div>
              )}

              {rightTab === 'commits' && (
                <CommitsPane
                  key={`${projectSlug}:${activeBranch}`}
                  projectSlug={projectSlug}
                  branch={activeBranch}
                  activeCommitSha={selectedCommitParam}
                  onSelectCommit={selectCommitRef}
                />
              )}
            </aside>
          )}
        </div>

        {/* Right Tool Window Stripe */}
        <aside className="ide-stripe ide-stripe-right">
          <div className="ide-stripe-group">
            <button
              type="button"
              className={`stripe-btn ${rightOpen && rightTab === 'tasks' ? 'active' : ''}`}
              title="Project Tasks (Alt+T)"
              onClick={() => {
                if (rightOpen && rightTab === 'tasks') setRightOpen(false)
                else {
                  setRightTab('tasks')
                  setRightOpen(true)
                }
              }}
            >
              <CheckSquare size={16} />
            </button>
            <button
              type="button"
              className={`stripe-btn ${rightOpen && rightTab === 'branches' ? 'active' : ''}`}
              title="Branches"
              onClick={() => {
                if (rightOpen && rightTab === 'branches') setRightOpen(false)
                else {
                  setRightTab('branches')
                  setRightOpen(true)
                }
              }}
            >
              <GitBranch size={16} />
            </button>
            <button
              type="button"
              className={`stripe-btn ${rightOpen && rightTab === 'commits' ? 'active' : ''}`}
              title="Commits"
              onClick={() => {
                if (rightOpen && rightTab === 'commits') setRightOpen(false)
                else {
                  setRightTab('commits')
                  setRightOpen(true)
                }
              }}
            >
              <GitCommitHorizontal size={16} />
            </button>
          </div>
        </aside>
      </div>

      <StatusBar
        left={
          <span className="mono">
            {project.slug}{' '}
            <span style={{ color: 'var(--text-dim)', margin: '0 6px' }}>|</span>{' '}
            {selectedCommitParam ? `commit: ${selectedCommitParam.slice(0, 7)}` : `branch: ${activeBranch}`}
          </span>
        }
        right={
          <span className="mono">
            {lang ? `${lang.label} · UTF-8` : 'UTF-8'}
          </span>
        }
      />
    </div>
  )
}
