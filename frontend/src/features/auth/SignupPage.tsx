import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { makeSlug } from '../../utils/slug'

export function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [fullname, setFullname] = useState('')
  const [username, setUsername] = useState('')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [email, setEmail] = useState('')
  const [description, setDescription] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const finalUsername = (usernameTouched ? username : makeSlug(fullname)).trim()
    if (!finalUsername) {
      setError('Please enter a valid username.')
      return
    }
    if (finalUsername.toLowerCase() === 'me') {
      setError('"me" is a reserved username. Please choose another.')
      return
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      await signUp({
        username: finalUsername,
        fullname: fullname.trim(),
        email: email.trim(),
        description: description.trim() || 'Developer',
        password,
      })
      navigate('/', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create account'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-canvas)',
        padding: 20,
      }}
    >
      <div
        className="ide-island"
        style={{ width: '100%', maxWidth: 420, padding: '24px 24px 20px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <span className="brand-glyph" style={{ width: 28, height: 28, fontSize: 12 }}>
            Py
          </span>
          <div>
            <h1 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--text-bright)' }}>
              Create workspace account
            </h1>
            <div className="muted" style={{ fontSize: 12 }}>
              Start managing repos, folders, and team tasks
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {error && <div className="alert alert-error">{error}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="field">
              <span className="field-label">Full name</span>
              <input
                className="input"
                value={fullname}
                onChange={(e) => {
                  const val = e.target.value
                  setFullname(val)
                  if (!usernameTouched) setUsername(makeSlug(val))
                }}
                placeholder="Ada Lovelace"
                autoFocus
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Username</span>
              <input
                className="input mono"
                value={username}
                onChange={(e) => {
                  setUsernameTouched(true)
                  setUsername(e.target.value.toLowerCase())
                }}
                placeholder="ada-lovelace"
                autoComplete="username"
                required
              />
            </label>
          </div>

          <label className="field">
            <span className="field-label">Email</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Short bio / role</span>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Backend engineer"
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', height: 32, marginTop: 4 }}
            disabled={submitting}
          >
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <div className="divider" style={{ margin: '18px 0 14px' }} />

        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: '#6ea0f7' }}>
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
