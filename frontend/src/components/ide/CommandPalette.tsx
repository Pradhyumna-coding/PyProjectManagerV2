import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Box, CheckSquare, ExternalLink, Search, Settings, Users } from 'lucide-react'
import { fetchProjects } from '../../api/projects'
import { fetchTeams } from '../../api/teams'
import { useFolders } from '../../hooks/useFolders'
import { collectUniqueExternalItems } from '../../utils/folderTree'
import { GitHubIcon } from '../ui/GitHubIcon'

interface CommandPaletteProps {
  onClose: () => void
}

interface PaletteItem {
  id: string
  label: string
  meta: string
  icon: React.ReactNode
  onSelect: () => void
}

export function CommandPalette({ onClose }: CommandPaletteProps) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchProjects({ limit: 50 }),
  })
  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: () => fetchTeams({ limit: 50 }),
  })
  const { tree } = useFolders()
  const externals = useMemo(() => collectUniqueExternalItems(tree.root), [tree.root])

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase()
    const list: PaletteItem[] = []

    for (const p of projects) {
      list.push({
        id: `p-${p.project_id}`,
        label: p.project_name,
        meta: `Project · ${p.slug}`,
        icon: <Box size={14} className="muted" />,
        onSelect: () => navigate(`/projects/${p.slug}`),
      })
    }
    for (const ext of externals) {
      list.push({
        id: `e-${ext.id}`,
        label: ext.project_name,
        meta: `GitHub · ${ext.url}`,
        icon: <GitHubIcon size={14} className="muted" />,
        onSelect: () => window.open(ext.url, '_blank', 'noopener,noreferrer'),
      })
    }
    for (const t of teams) {
      list.push({
        id: `t-${t.team_id}`,
        label: t.team_name,
        meta: `Team · ${t.slug}`,
        icon: <Users size={14} className="muted" />,
        onSelect: () => navigate(`/teams/${t.slug}`),
      })
    }

    list.push(
      {
        id: 'nav-projects',
        label: 'Go to Projects',
        meta: 'Workspace',
        icon: <Box size={14} className="muted" />,
        onSelect: () => navigate('/'),
      },
      {
        id: 'nav-tasks',
        label: 'Go to Tasks',
        meta: 'My assigned & created tasks',
        icon: <CheckSquare size={14} className="muted" />,
        onSelect: () => navigate('/tasks'),
      },
      {
        id: 'nav-teams',
        label: 'Go to Teams',
        meta: 'Teams & members',
        icon: <Users size={14} className="muted" />,
        onSelect: () => navigate('/teams'),
      },
      {
        id: 'nav-settings',
        label: 'Go to Settings',
        meta: 'Profile, security & integrations',
        icon: <Settings size={14} className="muted" />,
        onSelect: () => navigate('/settings'),
      },
    )

    if (!q) return list.slice(0, 12)
    return list
      .filter((it) => it.label.toLowerCase().includes(q) || it.meta.toLowerCase().includes(q))
      .slice(0, 14)
  }, [projects, externals, teams, query, navigate])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((i) => Math.min(items.length - 1, i + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((i) => Math.max(0, i - 1))
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault()
        items[selectedIndex].onSelect()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [items, selectedIndex, onClose])

  return (
    <div
      className="modal-backdrop"
      style={{ alignItems: 'flex-start', paddingTop: '12vh' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 520 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <Search size={15} className="muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to project, GitHub link, team, or view..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-bright)',
              fontSize: 13.5,
            }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div style={{ maxHeight: 340, overflowY: 'auto', padding: 6 }}>
          {items.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No matching projects, teams, or actions.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onSelect()
                  onClose()
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 'var(--radius-sm)',
                  textAlign: 'left',
                  background: idx === selectedIndex ? 'var(--bg-active)' : 'transparent',
                  color: idx === selectedIndex ? 'var(--text-bright)' : 'var(--text-primary)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  {item.icon}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.label}
                  </span>
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11.5,
                    color: idx === selectedIndex ? '#cbd6ea' : 'var(--text-muted)',
                    maxWidth: 220,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.id.startsWith('e-') && <ExternalLink size={11} />}
                  {item.meta}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
