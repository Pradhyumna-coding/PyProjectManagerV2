import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Eye,
  GitBranch,
  PenLine,
  Plus,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchProjects } from '../../api/projects'
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  fetchTeamMembers,
  fetchTeams,
  updateTeamMember,
} from '../../api/teams'
import { searchUsers } from '../../api/users'
import { AppShell } from '../../components/ide/AppShell'
import { Avatar } from '../../components/ui/Avatar'
import { Dropdown, type DropdownOption } from '../../components/ui/Dropdown'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useUsersCache } from '../../hooks/useUsersCache'
import type { TeamRole } from '../../types/team'
import { makeSlug } from '../../utils/slug'

const ADD_ROLE_OPTIONS: DropdownOption<TeamRole>[] = [
  { value: 'contributor', label: 'Contributor', icon: <PenLine size={12} style={{ color: 'var(--accent-blue)' }} /> },
  { value: 'reader', label: 'Reader', icon: <Eye size={12} style={{ color: 'var(--text-muted)' }} /> },
  { value: 'lead', label: 'Lead', icon: <Shield size={12} style={{ color: 'var(--accent-amber)' }} /> },
]

const MANAGE_ROLE_OPTIONS: DropdownOption<TeamRole>[] = [
  { value: 'lead', label: 'Lead (transfer)', icon: <Shield size={12} style={{ color: 'var(--accent-amber)' }} /> },
  { value: 'contributor', label: 'Contributor', icon: <PenLine size={12} style={{ color: 'var(--accent-blue)' }} /> },
  { value: 'reader', label: 'Reader', icon: <Eye size={12} style={{ color: 'var(--text-muted)' }} /> },
  { value: 'default', label: 'Remove member', icon: <UserMinus size={12} style={{ color: 'var(--accent-red)' }} />, danger: true },
]

export function TeamsPage() {
  const { teamSlug } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuth()
  const { notify } = useToast()

  const [showCreateTeam, setShowCreateTeam] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)
  const [teamName, setTeamName] = useState('')
  const [teamSlugInput, setTeamSlugInput] = useState('')
  const [teamDesc, setTeamDesc] = useState('')
  const [memberSearch, setMemberSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedRole, setSelectedRole] = useState<TeamRole>('contributor')
  const [modalError, setModalError] = useState<string | null>(null)

  const { data: teams = [], isLoading: teamsLoading } = useQuery({
    queryKey: ['teams'],
    queryFn: () => fetchTeams({ limit: 50 }),
  })

  const activeTeam = teams.find((t) => t.slug === teamSlug) ?? teams[0] ?? null

  const { data: members = [] } = useQuery({
    queryKey: ['team-members', activeTeam?.slug],
    queryFn: () => fetchTeamMembers(activeTeam!.slug),
    enabled: Boolean(activeTeam?.slug),
  })

  const { data: teamProjects = [] } = useQuery({
    queryKey: ['team-projects', activeTeam?.slug],
    queryFn: () => fetchProjects({ team: activeTeam!.slug, limit: 50 }),
    enabled: Boolean(activeTeam?.slug),
  })

  const trimmedSearch = memberSearch.trim()
  const { data: searchResults = [], isFetching: searchingUsers } = useQuery({
    queryKey: ['user-search', trimmedSearch],
    queryFn: () => searchUsers({ username: trimmedSearch, n: 10 }),
    enabled: showAddMember && trimmedSearch.length >= 1,
  })

  const memberIds = useMemo(() => members.map((m) => m.user_id), [members])
  const usersCache = useUsersCache(memberIds)

  const isLead = activeTeam?.team_lead_id === currentUser?.user_id

  const createTeamMutation = useMutation({
    mutationFn: () =>
      createTeam({
        team_name: teamName.trim(),
        slug: (teamSlugInput || makeSlug(teamName)).trim(),
        description: teamDesc.trim() || `${teamName.trim()} team`,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      setShowCreateTeam(false)
      setTeamName('')
      setTeamSlugInput('')
      setTeamDesc('')
      setModalError(null)
      notify(`Created team "${created.team_name}"`, 'success')
      navigate(`/teams/${created.slug}`)
    },
    onError: (err) => setModalError(getApiErrorMessage(err, 'Could not create team')),
  })

  const deleteTeamMutation = useMutation({
    mutationFn: (slug: string) => deleteTeam(slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      notify('Team deleted', 'info')
      navigate('/teams', { replace: true })
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Could not delete team'), 'error'),
  })

  const addMemberMutation = useMutation({
    mutationFn: () =>
      addTeamMember(activeTeam!.slug, {
        user_id: selectedUserId,
        role: selectedRole,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members', activeTeam?.slug] })
      setShowAddMember(false)
      setMemberSearch('')
      setSelectedUserId('')
      setModalError(null)
      notify('Member added', 'success')
    },
    onError: (err) => setModalError(getApiErrorMessage(err, 'Could not add member')),
  })

  const updateMemberMutation = useMutation({
    mutationFn: ({ username, role }: { username: string; role: TeamRole }) =>
      updateTeamMember(activeTeam!.slug, username, { role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members', activeTeam?.slug] })
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      notify('Member role updated', 'success')
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Could not update role'), 'error'),
  })

  return (
    <AppShell
      statusLeft={<span>Teams</span>}
      statusRight={<span className="mono">{teams.length} teams</span>}
    >
      {/* Left list of teams */}
      <aside className="ide-island" style={{ width: 256, flexShrink: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 40,
            padding: '0 10px 0 12px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text-bright)' }}>
            Teams
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setModalError(null)
              setShowCreateTeam(true)
            }}
          >
            <Plus size={12} />
            Team
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {teamsLoading ? (
            <div className="muted" style={{ padding: 10, fontSize: 12 }}>Loading...</div>
          ) : teams.length === 0 ? (
            <div className="muted" style={{ padding: 12, fontSize: 12 }}>
              No teams yet. Create one to collaborate on projects.
            </div>
          ) : (
            teams.map((t) => {
              const active = activeTeam?.team_id === t.team_id
              return (
                <button
                  key={t.team_id}
                  type="button"
                  onClick={() => navigate(`/teams/${t.slug}`)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-md)',
                    textAlign: 'left',
                    background: active ? 'var(--bg-active)' : 'transparent',
                    color: active ? 'var(--text-bright)' : 'var(--text-primary)',
                  }}
                >
                  <span style={{ fontWeight: 500, fontSize: 12.5 }}>{t.team_name}</span>
                  <span className="mono" style={{ fontSize: 11, color: active ? '#cbd6ea' : 'var(--text-muted)' }}>
                    {t.slug}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* Right team detail — full width with responsive card grids */}
      <section className="ide-island ide-island-full" style={{ overflowY: 'auto' }}>
        {!activeTeam ? (
          <div className="empty-state" style={{ flex: 1 }}>
            <Users size={22} className="muted" />
            <div className="empty-state-title">Select or create a team</div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateTeam(true)}
            >
              <Plus size={14} />
              Create team
            </button>
          </div>
        ) : (
          <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 22, width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: 'var(--text-bright)' }}>
                    {activeTeam.team_name}
                  </h1>
                  <span className="badge mono">{activeTeam.slug}</span>
                </div>
                <p className="muted" style={{ margin: '5px 0 0', fontSize: 13 }}>
                  {activeTeam.description}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {isLead && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setModalError(null)
                        setMemberSearch('')
                        setSelectedUserId('')
                        setShowAddMember(true)
                      }}
                    >
                      <UserPlus size={13} />
                      Add member
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => deleteTeamMutation.mutate(activeTeam.slug)}
                    >
                      <Trash2 size={13} />
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Members — responsive multi-column grid */}
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-bright)', marginBottom: 10 }}>
                Members ({members.length})
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                  gap: 10,
                }}
              >
                {members.map((m) => {
                  const u = usersCache.get(m.user_id)
                  const username = u?.username ?? m.user_id.slice(0, 8)
                  const isSelf = m.user_id === currentUser?.user_id
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-canvas)',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <Avatar name={username} size={26} />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 12.5,
                              fontWeight: 500,
                              color: 'var(--text-bright)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {u?.username ? (
                              <Link to={`/users/${u.username}`} style={{ color: 'var(--text-bright)' }}>
                                {username}
                              </Link>
                            ) : (
                              username
                            )}
                          </div>
                          <div
                            className="muted"
                            style={{
                              fontSize: 11.5,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {u?.email ?? u?.fullname ?? ''}
                          </div>
                        </div>
                      </div>
                      <div style={{ flexShrink: 0, width: isLead && !isSelf && u?.username ? 132 : 'auto' }}>
                        {isLead && !isSelf && u?.username ? (
                          <Dropdown
                            value={m.role}
                            options={MANAGE_ROLE_OPTIONS}
                            size="sm"
                            align="right"
                            onChange={(role) =>
                              updateMemberMutation.mutate({
                                username: u.username,
                                role,
                              })
                            }
                            ariaLabel={`Role for ${username}`}
                          />
                        ) : (
                          <span className={`badge ${m.role === 'lead' ? 'badge-blue' : ''}`}>
                            {m.role}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Team projects — responsive multi-column grid */}
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-bright)', marginBottom: 10 }}>
                Team Projects ({teamProjects.length})
              </div>
              {teamProjects.length === 0 ? (
                <div
                  className="muted"
                  style={{
                    padding: 16,
                    fontSize: 12.5,
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-canvas)',
                  }}
                >
                  No projects owned by this team yet.
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                    gap: 10,
                  }}
                >
                  {teamProjects.map((p) => (
                    <div
                      key={p.project_id}
                      onClick={() => navigate(`/projects/${p.slug}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') navigate(`/projects/${p.slug}`)
                      }}
                      className="team-proj-card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        padding: '11px 13px',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-canvas)',
                        cursor: 'pointer',
                        transition: 'border-color 110ms ease, background-color 110ms ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                          <GitBranch size={13} style={{ color: 'var(--accent-blue)', flexShrink: 0 }} />
                          <span
                            style={{
                              color: 'var(--text-bright)',
                              fontWeight: 500,
                              fontSize: 12.5,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {p.project_name}
                          </span>
                        </div>
                        <span className="badge">{p.is_private ? 'Private' : 'Public'}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.description}
                      </div>
                      <div className="mono muted" style={{ fontSize: 11 }}>
                        {p.slug} · {p.default_branch}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        <style>{`.team-proj-card:hover { border-color: var(--border-strong) !important; background: var(--bg-surface) !important; }`}</style>
      </section>

      {showCreateTeam && (
        <Modal
          title="Create team"
          onClose={() => setShowCreateTeam(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreateTeam(false)}>
                Cancel
              </button>
              <button
                type="submit"
                form="create-team-form"
                className="btn btn-primary"
                disabled={createTeamMutation.isPending}
              >
                Create team
              </button>
            </>
          }
        >
          <form
            id="create-team-form"
            onSubmit={(e) => {
              e.preventDefault()
              setModalError(null)
              createTeamMutation.mutate()
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 11 }}
          >
            {modalError && <div className="alert alert-error">{modalError}</div>}
            <label className="field">
              <span className="field-label">Team name</span>
              <input
                className="input"
                value={teamName}
                onChange={(e) => {
                  setTeamName(e.target.value)
                  setTeamSlugInput(makeSlug(e.target.value))
                }}
                placeholder="Core Backend"
                autoFocus
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Slug</span>
              <input
                className="input mono"
                value={teamSlugInput}
                onChange={(e) => setTeamSlugInput(e.target.value.toLowerCase())}
                placeholder="core-backend"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Description</span>
              <textarea
                className="textarea"
                value={teamDesc}
                onChange={(e) => setTeamDesc(e.target.value)}
                placeholder="What this team maintains"
                required
              />
            </label>
          </form>
        </Modal>
      )}

      {showAddMember && activeTeam && (
        <Modal
          title={`Add member to ${activeTeam.team_name}`}
          onClose={() => setShowAddMember(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setShowAddMember(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!selectedUserId || addMemberMutation.isPending}
                onClick={() => addMemberMutation.mutate()}
              >
                Add member
              </button>
            </>
          }
        >
          {modalError && <div className="alert alert-error">{modalError}</div>}
          <label className="field">
            <span className="field-label">Search user by username</span>
            <input
              className="input"
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value)
                setSelectedUserId('')
              }}
              placeholder="Type at least 1 character..."
              autoFocus
            />
          </label>
          <div
            style={{
              maxHeight: 170,
              overflowY: 'auto',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-canvas)',
            }}
          >
            {trimmedSearch.length === 0 ? (
              <div className="muted" style={{ padding: '12px 10px', fontSize: 12 }}>
                Start typing a username to search users.
              </div>
            ) : searchingUsers ? (
              <div className="muted" style={{ padding: '12px 10px', fontSize: 12 }}>
                Searching...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="muted" style={{ padding: '12px 10px', fontSize: 12 }}>
                No matching users found.
              </div>
            ) : (
              searchResults.map((u) => (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => setSelectedUserId(u.user_id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '7px 10px',
                    textAlign: 'left',
                    background: selectedUserId === u.user_id ? 'var(--bg-active)' : 'transparent',
                    color: 'var(--text-bright)',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="mono" style={{ fontSize: 12 }}>{u.username}</span>
                  <span className="muted" style={{ fontSize: 11.5 }}>{u.email}</span>
                </button>
              ))
            )}
          </div>
          <div className="field">
            <span className="field-label">Role</span>
            <Dropdown
              value={selectedRole}
              options={ADD_ROLE_OPTIONS}
              onChange={setSelectedRole}
              ariaLabel="Member role"
            />
          </div>
        </Modal>
      )}
    </AppShell>
  )
}
