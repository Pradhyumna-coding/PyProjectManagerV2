import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { getApiErrorMessage } from '../../api/client'
import { changePassword, disableUser, updateUser } from '../../api/users'
import { AppShell } from '../../components/ide/AppShell'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

type SettingsTab = 'profile' | 'security' | 'integrations'

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [tab, setTab] = useState<SettingsTab>('profile')

  const [fullname, setFullname] = useState(user?.fullname ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [description, setDescription] = useState(user?.description ?? '')
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [confirmDisable, setConfirmDisable] = useState(false)

  const profileMutation = useMutation({
    mutationFn: () =>
      updateUser(user!.user_id, {
        fullname: fullname.trim(),
        email: email.trim(),
        description: description.trim(),
      }),
    onSuccess: async () => {
      await refreshUser()
      setProfileMsg({ kind: 'ok', text: 'Profile updated.' })
      notify('Profile saved', 'success')
    },
    onError: (err) => setProfileMsg({ kind: 'err', text: getApiErrorMessage(err, 'Could not update profile') }),
  })

  const passwordMutation = useMutation({
    mutationFn: () =>
      changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      setPwMsg({ kind: 'ok', text: 'Password changed successfully.' })
      notify('Password updated', 'success')
    },
    onError: (err) => setPwMsg({ kind: 'err', text: getApiErrorMessage(err, 'Could not change password') }),
  })

  const disableMutation = useMutation({
    mutationFn: () => disableUser(user!.user_id),
    onSuccess: () => {
      logout()
      navigate('/login', { replace: true })
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Could not disable account'), 'error'),
  })

  return (
    <AppShell statusLeft={<span>Settings</span>}>
      <section className="ide-island ide-island-full" style={{ overflowY: 'auto' }}>
        <div style={{ padding: '22px 26px', maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h1 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 600, color: 'var(--text-bright)' }}>
              Settings
            </h1>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-item ${tab === 'profile' ? 'active' : ''}`}
                onClick={() => setTab('profile')}
              >
                Profile
              </button>
              <button
                type="button"
                className={`segmented-item ${tab === 'security' ? 'active' : ''}`}
                onClick={() => setTab('security')}
              >
                Security
              </button>
              <button
                type="button"
                className={`segmented-item ${tab === 'integrations' ? 'active' : ''}`}
                onClick={() => setTab('integrations')}
              >
                Integrations
              </button>
            </div>
          </div>

          {tab === 'profile' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setProfileMsg(null)
                profileMutation.mutate()
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              {profileMsg && (
                <div className={`alert ${profileMsg.kind === 'ok' ? 'alert-success' : 'alert-error'}`}>
                  {profileMsg.text}
                </div>
              )}
              <label className="field">
                <span className="field-label">Username</span>
                <input className="input mono" value={user?.username ?? ''} disabled />
              </label>
              <label className="field">
                <span className="field-label">Full name</span>
                <input className="input" value={fullname} onChange={(e) => setFullname(e.target.value)} required />
              </label>
              <label className="field">
                <span className="field-label">Email</span>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label className="field">
                <span className="field-label">Bio / description</span>
                <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} required />
              </label>
              <div>
                <button type="submit" className="btn btn-primary" disabled={profileMutation.isPending}>
                  {profileMutation.isPending ? 'Saving...' : 'Save profile'}
                </button>
              </div>
            </form>
          )}

          {tab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  setPwMsg(null)
                  passwordMutation.mutate()
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                {pwMsg && (
                  <div className={`alert ${pwMsg.kind === 'ok' ? 'alert-success' : 'alert-error'}`}>
                    {pwMsg.text}
                  </div>
                )}
                <label className="field">
                  <span className="field-label">Current password</span>
                  <input
                    className="input"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span className="field-label">New password</span>
                  <input
                    className="input"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </label>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={passwordMutation.isPending}>
                    Update password
                  </button>
                </div>
              </form>

              <div className="divider" />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#eb8484' }}>Disable account</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Disabling your account logs you out and prevents future sign-ins until re-enabled.
                </div>
                {!confirmDisable ? (
                  <div>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDisable(true)}>
                      Disable my account
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => disableMutation.mutate()}
                      disabled={disableMutation.isPending}
                    >
                      Confirm disable
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDisable(false)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'integrations' && (
            <div
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
                background: 'var(--bg-canvas)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <GitHubIcon size={22} className="bright" />
                <div>
                  <div style={{ fontWeight: 500, color: 'var(--text-bright)' }}>GitHub</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Manual external repo links are active in <span className="mono">folders.json</span>. Automatic OAuth / PAT syncing is planned for a future backend update.
                  </div>
                </div>
              </div>
              <span className="badge">Planned</span>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  )
}
