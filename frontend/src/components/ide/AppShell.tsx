import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Box, CheckSquare, LogOut, Search, Settings, User as UserIcon, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Avatar } from '../ui/Avatar'
import { CommandPalette } from './CommandPalette'
import { StatusBar } from './StatusBar'

interface AppShellProps {
  children: React.ReactNode
  searchValue?: string
  onSearchChange?: (val: string) => void
  statusLeft?: React.ReactNode
  statusRight?: React.ReactNode
}

export function AppShell({
  children,
  searchValue,
  onSearchChange,
  statusLeft,
  statusRight,
}: AppShellProps) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuOpen])

  const path = location.pathname
  const isProjects = path === '/' || path.startsWith('/projects')
  const isTasks = path.startsWith('/tasks')
  const isTeams = path.startsWith('/teams')
  const isSettings = path.startsWith('/settings')

  return (
    <div className="ide-shell">
      <header className="ide-toolbar">
        <div className="ide-toolbar-left">
          <Link to="/" className="brand-link">
            <span className="brand-glyph">Py</span>
            <span>PyProjectManager</span>
          </Link>
        </div>

        <div className="ide-toolbar-center">
          <div className="toolbar-search">
            <Search size={13} />
            {onSearchChange ? (
              <input
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Filter projects, teams, or tasks..."
                aria-label="Filter projects, teams, or tasks"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                style={{
                  flex: 1,
                  textAlign: 'left',
                  color: 'var(--text-muted)',
                  fontSize: 12.5,
                }}
              >
                Search projects, teams, or tasks...
              </button>
            )}
            <button
              type="button"
              className="kbd"
              onClick={() => setPaletteOpen(true)}
              title="Open Quick Jump (Ctrl+K)"
            >
              Ctrl+K
            </button>
          </div>
        </div>

        <div className="ide-toolbar-right">
          <div className="dropdown-anchor" ref={menuRef}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ gap: 7, padding: '0 7px' }}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <Avatar name={user?.username ?? 'U'} size={22} />
              <span style={{ color: 'var(--text-bright)', fontSize: 12.5 }}>
                {user?.username ?? 'account'}
              </span>
            </button>
            {menuOpen && (
              <div className="dropdown-menu">
                <div style={{ padding: '6px 8px 8px', borderBottom: '1px solid var(--border-subtle)', marginBottom: 4 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-bright)' }}>
                    {user?.fullname}
                  </div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{user?.email}</div>
                </div>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setMenuOpen(false)
                    if (user?.username) navigate(`/users/${user.username}`)
                  }}
                >
                  <UserIcon size={13} />
                  Profile
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setMenuOpen(false)
                    navigate('/settings')
                  }}
                >
                  <Settings size={13} />
                  Settings
                </button>
                <button
                  type="button"
                  className="dropdown-item danger"
                  onClick={() => {
                    setMenuOpen(false)
                    logout()
                    navigate('/login')
                  }}
                >
                  <LogOut size={13} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="ide-body">
        <aside className="ide-stripe ide-stripe-left" aria-label="Main navigation">
          <div className="ide-stripe-group">
            <Link
              to="/"
              className={`stripe-btn ${isProjects ? 'active' : ''}`}
              title="Projects"
              aria-label="Projects"
            >
              <Box size={17} strokeWidth={1.8} />
            </Link>
            <Link
              to="/tasks"
              className={`stripe-btn ${isTasks ? 'active' : ''}`}
              title="Tasks"
              aria-label="Tasks"
            >
              <CheckSquare size={17} strokeWidth={1.8} />
            </Link>
            <Link
              to="/teams"
              className={`stripe-btn ${isTeams ? 'active' : ''}`}
              title="Teams"
              aria-label="Teams"
            >
              <Users size={17} strokeWidth={1.8} />
            </Link>
          </div>
          <div className="ide-stripe-group">
            <Link
              to="/settings"
              className={`stripe-btn ${isSettings ? 'active' : ''}`}
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={17} strokeWidth={1.8} />
            </Link>
          </div>
        </aside>

        <main className="ide-workspace">{children}</main>
      </div>

      <StatusBar left={statusLeft} right={statusRight} />

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  )
}
