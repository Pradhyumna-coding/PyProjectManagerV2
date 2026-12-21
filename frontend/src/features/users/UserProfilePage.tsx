import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Calendar, Mail, Settings } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchUserByUsername } from '../../api/users'
import { AppShell } from '../../components/ide/AppShell'
import { Avatar } from '../../components/ui/Avatar'
import { useAuth } from '../../context/AuthContext'
import { formatShortDate } from '../../utils/time'

export function UserProfilePage() {
  const { username = '' } = useParams()
  const { user: currentUser } = useAuth()
  const isSelf = currentUser?.username.toLowerCase() === username.toLowerCase()

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['user', 'username', username],
    queryFn: () => fetchUserByUsername(username),
    enabled: Boolean(username),
    retry: false,
  })

  return (
    <AppShell
      statusLeft={
        <span className="mono">
          users / {username}
        </span>
      }
    >
      <section className="ide-island ide-island-full" style={{ overflowY: 'auto' }}>
        <div style={{ padding: '22px 26px', maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <Link
              to="/"
              className="btn btn-ghost btn-sm"
              style={{ padding: '0 6px', marginLeft: -6, color: 'var(--text-muted)' }}
            >
              <ArrowLeft size={13} />
              Back to workspace
            </Link>
          </div>

          {isLoading ? (
            <div className="muted" style={{ fontSize: 13 }}>Loading user profile...</div>
          ) : error || !profile ? (
            <div className="empty-state" style={{ alignItems: 'flex-start', textAlign: 'left', padding: '12px 0' }}>
              <div className="empty-state-title">User not found</div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {getApiErrorMessage(error, `No active user found with username "${username}".`)}
              </div>
            </div>
          ) : (
            <div
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--bg-canvas)',
                padding: '20px 22px',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <Avatar name={profile.username} size={52} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--text-bright)' }}>
                        {profile.fullname}
                      </h1>
                      <span className={`badge ${profile.disabled ? 'badge-red' : 'badge-green'}`}>
                        {profile.disabled ? 'Disabled' : 'Active'}
                      </span>
                    </div>
                    <div className="mono muted" style={{ fontSize: 13, marginTop: 2 }}>
                      @{profile.username}
                    </div>
                  </div>
                </div>

                {isSelf && (
                  <Link to="/settings" className="btn btn-secondary btn-sm">
                    <Settings size={13} />
                    Edit profile
                  </Link>
                )}
              </div>

              <div className="divider" />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  About
                </div>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                  {profile.description}
                </p>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                  paddingTop: 4,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-island)',
                    fontSize: 12.5,
                  }}
                >
                  <Mail size={14} className="muted" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Email</div>
                    <div style={{ color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {profile.email}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-island)',
                    fontSize: 12.5,
                  }}
                >
                  <Calendar size={14} className="muted" style={{ flexShrink: 0 }} />
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>Joined</div>
                    <div style={{ color: 'var(--text-bright)' }}>
                      {formatShortDate(profile.created_at)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  )
}
