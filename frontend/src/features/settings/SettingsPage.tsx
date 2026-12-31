import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { ExternalLink, RefreshCw, Unlink } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import {
  disconnectGithub,
  fetchGithubMe,
  getGithubConnectUrl,
} from '../../api/github'
import { changePassword, disableUser, updateUser } from '../../api/users'
import { AppShell } from '../../components/ide/AppShell'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { GitHubIcon } from '../../components/ui/GitHubIcon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatShortDate } from '../../utils/time'

type SettingsTab = 'profile' | 'security' | 'integrations'

function isValidTab(value: string | null): value is SettingsTab {
  return value === 'profile' || value === 'security' || value === 'integrations'
}

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab = searchParams.get('tab')
  const [tab, setTab] = useState<SettingsTab>(isValidTab(initialTab) ? initialTab : 'profile')

  const [fullname, setFullname] = useState(user?.fullname ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [description, setDescription] = useState(user?.description ?? '')
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [confirmDisable, setConfirmDisable] = useState(false)

  const [githubMsg, setGithubMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [connectingGithub, setConnectingGithub] = useState(false)
  const [confirmDisconnectGithub, setConfirmDisconnectGithub] = useState(false)

  // Handle OAuth callback redirect params (?tab=integrations&github=connected|error&reason=...)
  useEffect(() => {
    const tabParam = searchParams.get('tab')
    const githubParam = searchParams.get('github')
    const reasonParam = searchParams.get('reason')

    if (isValidTab(tabParam)) {
      setTab(tabParam)
    }

    if (githubParam === 'connected') {
      setGithubMsg({ kind: 'ok', text: 'GitHub account connected successfully.' })
      notify('GitHub connected', 'success')
      queryClient.invalidateQueries({ queryKey: ['github-me'] })
      queryClient.invalidateQueries({ queryKey: ['github-repos'] })
      const next = new URLSearchParams(searchParams)
      next.delete('github')
      next.delete('reason')
      setSearchParams(next, { replace: true })
    } else if (githubParam === 'error') {
      const msg = reasonParam ? `GitHub connection failed: ${reasonParam}` : 'GitHub connection failed.'
      setGithubMsg({ kind: 'err', text: msg })
      notify(msg, 'error')
      const next = new URLSearchParams(searchParams)
      next.delete('github')
      next.delete('reason')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams, notify, queryClient])

  const githubMeQuery = useQuery({
    queryKey: ['github-me'],
    queryFn: fetchGithubMe,
    enabled: tab === 'integrations',
    retry: (failureCount, err) => {
      if (axios.isAxiosError(err) && err.response?.status === 401) return false
      return failureCount < 1
    },
  })

  const githubUnlinked =
    githubMeQuery.isError &&
    axios.isAxiosError(githubMeQuery.error) &&
    githubMeQuery.error.response?.status === 401

  const githubOtherError = githubMeQuery.isError && !githubUnlinked

  const handleConnectGithub = async () => {
    setConnectingGithub(true)
    setGithubMsg(null)
    try {
      const { github_app } = await getGithubConnectUrl()
      window.location.href = github_app
    } catch (err) {
      setGithubMsg({
        kind: 'err',
        text: getApiErrorMessage(err, 'Could not start GitHub connection'),
      })
      setConnectingGithub(false)
    }
  }

  const disconnectGithubMutation = useMutation({
    mutationFn: disconnectGithub,
    onSuccess: () => {
      setConfirmDisconnectGithub(false)
      setGithubMsg({ kind: 'ok', text: 'GitHub account disconnected.' })
      notify('GitHub disconnected', 'info')
      queryClient.removeQueries({ queryKey: ['github-repos'] })
      queryClient.removeQueries({ queryKey: ['github-me'] })
      queryClient.invalidateQueries({ queryKey: ['github-me'] })
    },
    onError: (err) => {
      setConfirmDisconnectGithub(false)
      const msg = getApiErrorMessage(err, 'Could not disconnect GitHub account')
      setGithubMsg({ kind: 'err', text: msg })
      notify(msg, 'error')
    },
  })

  const selectTab = (nextTab: SettingsTab) => {
    setTab(nextTab)
    const next = new URLSearchParams(searchParams)
    next.set('tab', nextTab)
    setSearchParams(next, { replace: true })
  }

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

  const githubUser = githubMeQuery.isError ? undefined : githubMeQuery.data

  return (
    <AppShell statusLeft={<span>Settings</span>}>
      <section className="ide-island ide-island-full" style={{ overflowY: 'auto' }}>
        <div style={{ padding: '22px 26px', maxWidth: 660, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h1 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 600, color: 'var(--text-bright)' }}>
              Settings
            </h1>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-item ${tab === 'profile' ? 'active' : ''}`}
                onClick={() => selectTab('profile')}
              >
                Profile
              </button>
              <button
                type="button"
                className={`segmented-item ${tab === 'security' ? 'active' : ''}`}
                onClick={() => selectTab('security')}
              >
                Security
              </button>
              <button
                type="button"
                className={`segmented-item ${tab === 'integrations' ? 'active' : ''}`}
                onClick={() => selectTab('integrations')}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {githubMsg && (
                <div className={`alert ${githubMsg.kind === 'ok' ? 'alert-success' : 'alert-error'}`}>
                  {githubMsg.text}
                </div>
              )}

              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: 16,
                  background: 'var(--bg-canvas)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <GitHubIcon size={24} className="bright" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-bright)', fontSize: 13.5 }}>
                          GitHub
                        </span>
                        {githubMeQuery.isLoading && (
                          <span className="badge">Checking...</span>
                        )}
                        {githubUser && (
                          <span
                            className="badge"
                            style={{
                              color: 'var(--accent-green)',
                              borderColor: 'rgba(63, 185, 80, 0.35)',
                            }}
                          >
                            Connected
                          </span>
                        )}
                        {githubUnlinked && (
                          <span className="badge">Not connected</span>
                        )}
                        {githubOtherError && (
                          <span
                            className="badge"
                            style={{
                              color: '#eb8484',
                              borderColor: 'rgba(235, 132, 132, 0.35)',
                            }}
                          >
                            Error
                          </span>
                        )}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                        {githubMeQuery.isLoading && 'Checking your GitHub App connection status...'}
                        {githubUser && (
                          <>
                            Linked as{' '}
                            <a
                              href={`https://github.com/${githubUser.github_username}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mono"
                              style={{ color: 'var(--text-bright)' }}
                            >
                              @{githubUser.github_username}
                            </a>
                            {' · '}Connected {formatShortDate(githubUser.created_at)}
                          </>
                        )}
                        {githubUnlinked &&
                          'Connect your GitHub account to browse your repositories and organize them in your workspace.'}
                        {githubOtherError &&
                          getApiErrorMessage(githubMeQuery.error, 'Could not verify GitHub connection.')}
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {githubUser && (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => navigate('/?tab=github')}
                      >
                        <ExternalLink size={12} />
                        Browse repos
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleConnectGithub}
                        disabled={connectingGithub}
                      >
                        <RefreshCw size={12} />
                        {connectingGithub ? 'Redirecting...' : 'Reconnect'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setConfirmDisconnectGithub(true)}
                      >
                        <Unlink size={12} />
                        Disconnect
                      </button>
                    </>
                  )}

                  {githubUnlinked && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleConnectGithub}
                      disabled={connectingGithub}
                    >
                      <GitHubIcon size={13} />
                      {connectingGithub ? 'Redirecting...' : 'Connect GitHub'}
                    </button>
                  )}

                  {githubOtherError && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => githubMeQuery.refetch()}
                      disabled={githubMeQuery.isFetching}
                    >
                      <RefreshCw size={12} />
                      Retry
                    </button>
                  )}
                </div>
              </div>

              <div className="muted" style={{ fontSize: 12 }}>
                Project import, export, and commit syncing will appear here once the remaining GitHub endpoints are added to the backend.
              </div>
            </div>
          )}
        </div>
      </section>

      {confirmDisconnectGithub && githubUser && (
        <ConfirmModal
          title="Disconnect GitHub account?"
          description={
            <>
              This will revoke access tokens and uninstall the GitHub App for{' '}
              <span className="mono" style={{ color: 'var(--text-bright)' }}>
                @{githubUser.github_username}
              </span>
              . Any GitHub links saved in your virtual folders will stay in your workspace, and you can reconnect anytime.
            </>
          }
          confirmLabel="Disconnect GitHub"
          danger
          isPending={disconnectGithubMutation.isPending}
          onConfirm={() => disconnectGithubMutation.mutate()}
          onClose={() => setConfirmDisconnectGithub(false)}
        />
      )}
    </AppShell>
  )
}
