import { useMemo, useState } from 'react'
import { Folder } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import type { FolderItem, FolderTree } from '../../types/folders'
import {
  flattenFolders,
  getFolderIdsContainingItem,
  getItemKey,
} from '../../utils/folderTree'

interface LinkToFolderModalProps {
  item: FolderItem
  tree: FolderTree
  onSave: (targetFolderIds: Set<string>) => Promise<void>
  onClose: () => void
}

export function LinkToFolderModal({ item, tree, onSave, onClose }: LinkToFolderModalProps) {
  const flatFolders = useMemo(() => flattenFolders(tree.root), [tree.root])
  const itemKey = getItemKey(item)
  const [selected, setSelected] = useState<Set<string>>(() =>
    getFolderIdsContainingItem(tree.root, itemKey),
  )
  const [saving, setSaving] = useState(false)

  const toggle = (folderId: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(folderId)) next.delete(folderId)
      else next.add(folderId)
      return next
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(selected)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Link "${item.project_name}" to folders`}
      onClose={onClose}
      maxWidth={420}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save links'}
          </button>
        </>
      }
    >
      <div className="field-hint">
        Select any number of folders. Removing a link here never deletes the underlying project.
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: 6,
          background: 'var(--bg-canvas)',
          maxHeight: 280,
          overflowY: 'auto',
        }}
      >
        {flatFolders.map((f) => {
          const checked = selected.has(f.id)
          return (
            <label
              key={f.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 8px',
                paddingLeft: 8 + f.depth * 14,
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                background: checked ? 'var(--bg-active-muted)' : 'transparent',
                color: checked ? 'var(--text-bright)' : 'var(--text-primary)',
                fontSize: 12.5,
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(f.id)}
                style={{ accentColor: 'var(--accent-blue)' }}
              />
              <Folder size={13} className="muted" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {f.depth === 0 ? 'Workspace (root)' : f.name}
              </span>
            </label>
          )
        })}
      </div>
    </Modal>
  )
}
