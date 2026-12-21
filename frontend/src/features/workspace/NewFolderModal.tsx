import { useState } from 'react'
import { Modal } from '../../components/ui/Modal'

interface NewFolderModalProps {
  title?: string
  initialName?: string
  submitLabel?: string
  onSubmit: (name: string) => Promise<void> | void
  onClose: () => void
}

export function NewFolderModal({
  title = 'New folder',
  initialName = '',
  submitLabel = 'Create folder',
  onSubmit,
  onClose,
}: NewFolderModalProps) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Folder name is required.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit(trimmed)
      onClose()
    } catch {
      setError('Could not save folder.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      maxWidth={380}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="folder-form"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving ? 'Saving...' : submitLabel}
          </button>
        </>
      }
    >
      <form id="folder-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {error && <div className="alert alert-error">{error}</div>}
        <label className="field">
          <span className="field-label">Folder name</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Backend Services"
            autoFocus
            required
          />
          <span className="field-hint">
            Virtual folders only organize links — projects can appear in multiple folders.
          </span>
        </label>
      </form>
    </Modal>
  )
}
