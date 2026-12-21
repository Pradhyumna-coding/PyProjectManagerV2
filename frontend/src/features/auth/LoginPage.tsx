import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client'
import { useAuth } from '../../context/AuthContext'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(username.trim(), password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid username or password'))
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
        style={{ width: '100%', maxWidth: 380, padding: '24px 24px 20px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <span className="brand-glyph" style={{ width: 28, height: 28, fontSize: 12 }}>
            Py
          </span>
          <div>
            <h1 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--text-bright)' }}>
              PyProjectManager
            </h1>
            <div className="muted" style={{ fontSize: 12 }}>
              Sign in to your workspace
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error && <div className="alert alert-error">{error}</div>}

          <label className="field">
            <span className="field-label">Username</span>
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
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
              autoComplete="current-password"
              required
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', height: 32, marginTop: 4 }}
            disabled={submitting}
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="divider" style={{ margin: '18px 0 14px' }} />

        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
          No account yet?{' '}
          <Link to="/signup" style={{ color: '#6ea0f7' }}>
            Create one
          </Link>
        </div>
      </div>
    </div>
  )
}
