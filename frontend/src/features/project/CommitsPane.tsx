import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy, GitCommitHorizontal, GitMerge, Loader2 } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchBranchHead, fetchCommitGraph } from '../../api/git'
import { useToast } from '../../context/ToastContext'
import type { GitCommitGraph } from '../../types/git'
import {
  buildCommitGraphLayout,
  GRAPH_ROW_HEIGHT,
  laneX,
  rowCenterY,
  splitCommitMessage,
} from '../../utils/commitGraph'
import { formatRelativeTime, formatShortDate } from '../../utils/time'

interface CommitsPaneProps {
  projectSlug: string
  branch: string
  activeCommitSha?: string
  onSelectCommit?: (sha: string, isHead: boolean) => void
}

const INITIAL_DEPTH = 15
const LOAD_MORE_DEPTH = 20
const MIN_DETAILS_HEIGHT = 110
const MIN_GRAPH_HEIGHT = 120

export function CommitsPane({
  projectSlug,
  branch,
  activeCommitSha = '',
  onSelectCommit,
}: CommitsPaneProps) {
  const { notify } = useToast()
  const containerRef = useRef<HTMLDivElement>(null)

  // Stored ratio (0..1) of top commit details pane height
  const [splitRatio, setSplitRatio] = useState(0.4)
  const [isDragging, setIsDragging] = useState(false)

  const [extraCommits, setExtraCommits] = useState<GitCommitGraph>({})
  const [selectedSha, setSelectedSha] = useState<string>('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<string>('')
  const [copiedSha, setCopiedSha] = useState<string>('')

  const {
    data: headCommit,
    isLoading: headLoading,
    error: headError,
  } = useQuery({
    queryKey: ['branch-head', projectSlug, branch],
    queryFn: () => fetchBranchHead(projectSlug, branch),
    enabled: Boolean(projectSlug && branch),
    retry: false,
  })

  const {
    data: initialGraph,
    isLoading: graphLoading,
    error: graphError,
  } = useQuery({
    queryKey: ['commit-graph', projectSlug, headCommit?.id],
    queryFn: () =>
      fetchCommitGraph(projectSlug, {
        commit: headCommit!.id,
        depth: INITIAL_DEPTH,
      }),
    enabled: Boolean(projectSlug && headCommit?.id),
    retry: false,
  })

  const graphMap = useMemo<GitCommitGraph>(
    () => ({ ...(initialGraph ?? {}), ...extraCommits }),
    [initialGraph, extraCommits],
  )

  const effectiveSelectedSha = activeCommitSha || selectedSha || headCommit?.id || ''

  const layout = useMemo(
    () => buildCommitGraphLayout(graphMap, headCommit?.id),
    [graphMap, headCommit?.id],
  )

  const selectedCommit = effectiveSelectedSha ? graphMap[effectiveSelectedSha] : undefined
  const selectedParts = useMemo(
    () => splitCommitMessage(selectedCommit?.message ?? null),
    [selectedCommit?.message],
  )

  const handleSelectCommit = (sha: string) => {
    setSelectedSha(sha)
    const isHead = Boolean(headCommit?.id && sha === headCommit.id)
    onSelectCommit?.(sha, isHead)
  }

  // Resizable horizontal divider handling
  const startResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  useEffect(() => {
    if (!isDragging) return

    const onPointerMove = (e: PointerEvent) => {
      const container = containerRef.current
      if (!container) return
      const rect = container.getBoundingClientRect()
      const totalHeight = rect.height
      if (totalHeight <= 0) return

      const rawOffset = e.clientY - rect.top
      const maxDetailsHeight = Math.max(MIN_DETAILS_HEIGHT, totalHeight - MIN_GRAPH_HEIGHT)
      const clamped = Math.min(Math.max(rawOffset, MIN_DETAILS_HEIGHT), maxDetailsHeight)
      setSplitRatio(clamped / totalHeight)
    }

    const onPointerUp = () => {
      setIsDragging(false)
    }

    document.body.style.cursor = 'row-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    return () => {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [isDragging])

  const handleLoadMore = async () => {
    if (loadingMore || layout.frontierIds.length === 0) return
    setLoadingMore(true)
    setLoadMoreError('')

    try {
      const targets = layout.frontierIds.slice(0, 3)
      const chunks = await Promise.all(
        targets.map((sha) =>
          fetchCommitGraph(projectSlug, { commit: sha, depth: LOAD_MORE_DEPTH }),
        ),
      )

      setExtraCommits((prev) => {
        const next = { ...prev }
        for (const chunk of chunks) {
          Object.assign(next, chunk)
        }
        return next
      })
    } catch (err) {
      setLoadMoreError(getApiErrorMessage(err, 'Could not load older commits'))
    } finally {
      setLoadingMore(false)
    }
  }

  const copySha = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha)
      setCopiedSha(sha)
      notify('Copied commit SHA', 'success')
      window.setTimeout(() => {
        setCopiedSha((current) => (current === sha ? '' : current))
      }, 1500)
    } catch {
      notify('Could not copy commit SHA', 'error')
    }
  }

  const isLoading = headLoading || (Boolean(headCommit) && graphLoading && layout.rows.length === 0)
  const loadError = headError || graphError
  const isEmptyRepo =
    Boolean(loadError) &&
    axios.isAxiosError(loadError) &&
    loadError.response?.status === 404 &&
    getApiErrorMessage(loadError).toLowerCase().includes('empty')

  if (isLoading) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: 16,
          color: 'var(--text-muted)',
          fontSize: 12,
        }}
      >
        <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
        <span>Loading commit history...</span>
      </div>
    )
  }

  if (isEmptyRepo) {
    return (
      <div className="muted" style={{ padding: 14, fontSize: 12, lineHeight: 1.5 }}>
        No commits yet. Push your first commit to see the commit graph.
      </div>
    )
  }

  if (loadError) {
    return (
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-bright)' }}>
          Could not load commits
        </div>
        <div className="muted" style={{ fontSize: 11.5 }}>
          {getApiErrorMessage(loadError, 'Branch head or commit graph unavailable.')}
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <style>{`
        .commit-md { color: var(--text-primary); font-size: 11.5px; line-height: 1.5; }
        .commit-md p { margin: 0 0 6px; }
        .commit-md p:last-child { margin-bottom: 0; }
        .commit-md ul, .commit-md ol { margin: 0 0 6px; padding-left: 16px; }
        .commit-md ul:last-child, .commit-md ol:last-child { margin-bottom: 0; }
        .commit-md li { margin: 2px 0; }
        .commit-md code { font-family: var(--font-mono); font-size: 11px; background: var(--bg-surface); padding: 1px 4px; border-radius: 3px; color: var(--text-bright); }
        .commit-md pre { background: var(--bg-island); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 6px 8px; overflow-x: auto; margin: 4px 0; }
        .commit-md pre code { background: transparent; padding: 0; }
        .commit-md a { color: #6ea0f7; text-decoration: underline; }
      `}</style>

      {/* Top Pane: Commit Details */}
      <div
        style={{
          flex: `0 0 ${(splitRatio * 100).toFixed(2)}%`,
          minHeight: MIN_DETAILS_HEIGHT,
          overflowY: 'auto',
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          background: 'var(--bg-island)',
        }}
      >
        {!selectedCommit ? (
          <div className="muted" style={{ fontSize: 12 }}>
            Select a commit from the graph below to view its details.
          </div>
        ) : (
          <>
            {/* Heading on left, short SHA on right */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'var(--text-bright)',
                  lineHeight: 1.4,
                  wordBreak: 'break-word',
                  minWidth: 0,
                  flex: 1,
                }}
              >
                {selectedParts.subject}
              </div>

              <button
                type="button"
                className="badge mono"
                onClick={() => copySha(selectedCommit.id)}
                title={`Copy full SHA: ${selectedCommit.id}`}
                style={{ cursor: 'pointer', gap: 5, fontSize: 11, flexShrink: 0 }}
              >
                {copiedSha === selectedCommit.id ? (
                  <Check size={10} style={{ color: 'var(--accent-green)' }} />
                ) : (
                  <Copy size={10} />
                )}
                {selectedCommit.id.slice(0, 7)}
              </button>
            </div>

            {/* Author & Date on one row without labels */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 11.5,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  minWidth: 0,
                }}
                title={selectedCommit.author}
              >
                {selectedCommit.author}
              </span>
              <span
                className="muted"
                style={{ flexShrink: 0, fontSize: 11 }}
                title={new Date(selectedCommit.commit_time).toLocaleString()}
              >
                {formatShortDate(selectedCommit.commit_time)}
              </span>
            </div>

            {selectedCommit.committer !== selectedCommit.author && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, minWidth: 0 }}>
                <span className="muted" style={{ flexShrink: 0 }}>Committer</span>
                <span
                  style={{
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {selectedCommit.committer}
                </span>
              </div>
            )}

            {/* Markdown-formatted description body */}
            {selectedParts.body && (
              <div
                className="commit-md"
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  wordBreak: 'break-word',
                }}
              >
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {selectedParts.body}
                </ReactMarkdown>
              </div>
            )}

            {/* Parents */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
              <span className="muted" style={{ flexShrink: 0, width: 64 }}>Parents</span>
              {selectedCommit.parent_ids.length === 0 ? (
                <span className="muted" style={{ fontSize: 11 }}>Root commit</span>
              ) : (
                selectedCommit.parent_ids.map((parentId) => {
                  const isLoaded = parentId in graphMap
                  return (
                    <button
                      key={parentId}
                      type="button"
                      className="badge mono"
                      disabled={!isLoaded}
                      onClick={() => isLoaded && handleSelectCommit(parentId)}
                      title={
                        isLoaded
                          ? `Jump to ${parentId}`
                          : `${parentId} (click "Load older commits" below to inspect)`
                      }
                      style={{
                        cursor: isLoaded ? 'pointer' : 'default',
                        opacity: isLoaded ? 1 : 0.65,
                        fontSize: 10.5,
                      }}
                    >
                      {parentId.slice(0, 7)}
                    </button>
                  )
                })
              )}
            </div>
          </>
        )}
      </div>

      {/* Movable Horizontal Splitter */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize commit details and commit graph panes"
        onPointerDown={startResize}
        style={{
          height: 7,
          flexShrink: 0,
          cursor: 'row-resize',
          display: 'flex',
          alignItems: 'center',
          background: 'var(--bg-canvas)',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div
          style={{
            width: '100%',
            height: isDragging ? 2 : 1,
            background: isDragging ? 'var(--accent-blue)' : 'var(--border-subtle)',
            transition: 'background-color 120ms ease, height 120ms ease',
          }}
        />
      </div>

      {/* Bottom Pane: Commit Graph */}
      <div
        style={{
          flex: 1,
          minHeight: MIN_GRAPH_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--bg-canvas)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 26,
            padding: '0 10px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-island)',
            fontSize: 11,
            color: 'var(--text-muted)',
            flexShrink: 0,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <GitCommitHorizontal size={12} />
            Graph
          </span>
          <span className="mono">{layout.rows.length}</span>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          <div style={{ position: 'relative' }}>
            {/* Continuous SVG lane overlay */}
            <svg
              width={layout.svgWidth}
              height={layout.svgHeight}
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                pointerEvents: 'none',
                display: 'block',
              }}
            >
              {layout.edges.map((edge, idx) => (
                <path
                  key={idx}
                  d={edge.d}
                  fill="none"
                  stroke={edge.color}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  opacity={0.85}
                />
              ))}
              {layout.rows.map((row) => {
                const cx = laneX(row.lane)
                const cy = rowCenterY(row.row)
                const isSelected = row.commit.id === effectiveSelectedSha
                return (
                  <g key={row.commit.id}>
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={6.5}
                        fill="none"
                        stroke={row.color}
                        strokeWidth={1.4}
                        opacity={0.55}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={row.isMerge ? 4 : 3.5}
                      fill={row.isMerge ? 'var(--bg-canvas)' : row.color}
                      stroke={row.color}
                      strokeWidth={row.isMerge ? 1.8 : 1.5}
                    />
                  </g>
                )
              })}
            </svg>

            {/* Clickable Commit Rows */}
            {layout.rows.map((row) => {
              const isSelected = row.commit.id === effectiveSelectedSha
              const { subject } = splitCommitMessage(row.commit.message)
              return (
                <button
                  key={row.commit.id}
                  type="button"
                  onClick={() => handleSelectCommit(row.commit.id)}
                  title={`${subject}\n${row.commit.id}\n${row.commit.author} · ${formatShortDate(row.commit.commit_time)}`}
                  style={{
                    width: '100%',
                    height: GRAPH_ROW_HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    textAlign: 'left',
                    paddingLeft: layout.svgWidth + 6,
                    paddingRight: 10,
                    gap: 6,
                    background: isSelected ? 'var(--bg-active-muted)' : 'transparent',
                    borderLeft: isSelected ? '2px solid var(--accent-blue)' : '2px solid transparent',
                    cursor: 'pointer',
                    transition: 'background-color 90ms ease',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        minWidth: 0,
                      }}
                    >
                      {row.isMerge && (
                        <GitMerge
                          size={11}
                          style={{ flexShrink: 0, color: row.color }}
                        />
                      )}
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: isSelected ? 600 : 400,
                          color: isSelected ? 'var(--text-bright)' : 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {subject}
                      </span>
                    </div>
                    <div
                      className="muted"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        fontSize: 10.5,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {row.commit.author}
                      </span>
                      <span className="mono" style={{ flexShrink: 0 }}>
                        {formatRelativeTime(row.commit.commit_time)}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Load more footer */}
          {layout.frontierIds.length > 0 && (
            <div style={{ padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {loadMoreError && (
                <div style={{ fontSize: 11, color: '#f29a9a' }}>{loadMoreError}</div>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={loadingMore}
                onClick={handleLoadMore}
                style={{ width: '100%', height: 26, fontSize: 11.5 }}
              >
                {loadingMore ? 'Loading...' : 'Load older commits'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
