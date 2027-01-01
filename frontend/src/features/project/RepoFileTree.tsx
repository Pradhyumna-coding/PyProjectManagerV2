import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
} from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchTreeLayer } from '../../api/git'
import type { GitTreeEntry } from '../../types/git'

interface RepoFileTreeProps {
  projectSlug: string
  branch: string
  commit?: string
  activeFile: string
  onSelectFile: (filePath: string) => void
}

function sortEntries(entries: GitTreeEntry[]): GitTreeEntry[] {
  return [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

function joinPath(parentPath: string, name: string): string {
  const cleanParent = parentPath.replace(/^\/+|\/+$/g, '')
  return cleanParent ? `${cleanParent}/${name}` : name
}

interface TreeFolderRowProps {
  projectSlug: string
  branch: string
  commit?: string
  entry: GitTreeEntry
  fullPath: string
  depth: number
  activeFile: string
  onSelectFile: (filePath: string) => void
  expanded: Set<string>
  onToggle: (path: string) => void
}

function TreeFolderRow({
  projectSlug,
  branch,
  commit,
  entry,
  fullPath,
  depth,
  activeFile,
  onSelectFile,
  expanded,
  onToggle,
}: TreeFolderRowProps) {
  const isOpen = expanded.has(fullPath)
  const refKey = commit || branch

  const { data, isLoading, error } = useQuery({
    queryKey: ['repo-tree', projectSlug, refKey, fullPath],
    queryFn: () =>
      fetchTreeLayer(projectSlug, fullPath, commit ? { commit } : { branch }),
    enabled: isOpen,
    placeholderData: (prev) => prev,
    retry: false,
  })

  const children = data ? sortEntries(data.entries) : []

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggle(fullPath)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          width: '100%',
          height: 26,
          paddingRight: 8,
          paddingLeft: 8 + depth * 14,
          borderRadius: 'var(--radius-sm)',
          fontSize: 12,
          textAlign: 'left',
          color: 'var(--text-primary)',
        }}
        className="tree-node-btn"
      >
        {isOpen ? (
          <ChevronDown size={13} className="muted" style={{ flexShrink: 0 }} />
        ) : (
          <ChevronRight size={13} className="muted" style={{ flexShrink: 0 }} />
        )}
        {isOpen ? (
          <FolderOpen size={13} className="muted" style={{ flexShrink: 0 }} />
        ) : (
          <Folder size={13} className="muted" style={{ flexShrink: 0 }} />
        )}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {entry.name}
        </span>
      </button>

      {isOpen && (
        <div>
          {isLoading ? (
            <div
              className="muted"
              style={{ fontSize: 11.5, paddingLeft: 26 + (depth + 1) * 14, height: 24, display: 'flex', alignItems: 'center' }}
            >
              Loading...
            </div>
          ) : error ? (
            <div
              style={{
                fontSize: 11,
                color: '#f29a9a',
                paddingLeft: 26 + (depth + 1) * 14,
                paddingRight: 8,
                paddingTop: 3,
                paddingBottom: 3,
              }}
            >
              {getApiErrorMessage(error, 'Failed to load folder')}
            </div>
          ) : children.length === 0 ? (
            <div
              className="muted"
              style={{ fontSize: 11.5, paddingLeft: 26 + (depth + 1) * 14, height: 24, display: 'flex', alignItems: 'center' }}
            >
              Empty folder
            </div>
          ) : (
            children.map((child) => {
              const childPath = joinPath(fullPath, child.name)
              if (child.type === 'folder') {
                return (
                  <TreeFolderRow
                    key={child.sha + childPath}
                    projectSlug={projectSlug}
                    branch={branch}
                    commit={commit}
                    entry={child}
                    fullPath={childPath}
                    depth={depth + 1}
                    activeFile={activeFile}
                    onSelectFile={onSelectFile}
                    expanded={expanded}
                    onToggle={onToggle}
                  />
                )
              }
              const isActive = activeFile === childPath
              return (
                <button
                  key={child.sha + childPath}
                  type="button"
                  onClick={() => onSelectFile(childPath)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    width: '100%',
                    height: 26,
                    paddingRight: 8,
                    paddingLeft: 27 + (depth + 1) * 14,
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 12,
                    textAlign: 'left',
                    background: isActive ? 'var(--bg-active)' : 'transparent',
                    color: isActive ? 'var(--text-bright)' : 'var(--text-primary)',
                  }}
                  className={isActive ? '' : 'tree-node-btn'}
                >
                  <FileCode2 size={13} className="muted" style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {child.name}
                  </span>
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

export function RepoFileTree({
  projectSlug,
  branch,
  commit,
  activeFile,
  onSelectFile,
}: RepoFileTreeProps) {
  // All folders start collapsed (closed) by default
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const refKey = commit || branch

  const { data, isLoading, error } = useQuery({
    queryKey: ['repo-tree', projectSlug, refKey, ''],
    queryFn: () => fetchTreeLayer(projectSlug, '', commit ? { commit } : { branch }),
    placeholderData: (prev) => prev,
    retry: false,
  })

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  if (isLoading) {
    return (
      <div className="muted" style={{ padding: '12px 10px', fontSize: 12 }}>
        Loading files...
      </div>
    )
  }

  if (error) {
    return (
      <div className="muted" style={{ padding: '12px 10px', fontSize: 12, lineHeight: 1.45 }}>
        <div>{getApiErrorMessage(error, 'Could not load repository tree')}</div>
      </div>
    )
  }

  const rootEntries = data ? sortEntries(data.entries) : []

  if (rootEntries.length === 0) {
    return (
      <div className="muted" style={{ padding: '12px 10px', fontSize: 12 }}>
        Repository is empty.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <style>{`.tree-node-btn:hover { background: var(--bg-surface); color: var(--text-bright); }`}</style>
      {rootEntries.map((entry) => {
        const fullPath = entry.name
        if (entry.type === 'folder') {
          return (
            <TreeFolderRow
              key={entry.sha + fullPath}
              projectSlug={projectSlug}
              branch={branch}
              commit={commit}
              entry={entry}
              fullPath={fullPath}
              depth={0}
              activeFile={activeFile}
              onSelectFile={onSelectFile}
              expanded={expanded}
              onToggle={toggle}
            />
          )
        }
        const isActive = activeFile === fullPath
        return (
          <button
            key={entry.sha + fullPath}
            type="button"
            onClick={() => onSelectFile(fullPath)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              width: '100%',
              height: 26,
              paddingRight: 8,
              paddingLeft: 27,
              borderRadius: 'var(--radius-sm)',
              fontSize: 12,
              textAlign: 'left',
              background: isActive ? 'var(--bg-active)' : 'transparent',
              color: isActive ? 'var(--text-bright)' : 'var(--text-primary)',
            }}
            className={isActive ? '' : 'tree-node-btn'}
          >
            <FileCode2 size={13} className="muted" style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {entry.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}
