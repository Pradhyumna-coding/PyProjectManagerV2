import type { GitCommit, GitCommitGraph } from '../types/git'

export const GRAPH_ROW_HEIGHT = 40
export const GRAPH_LANE_WIDTH = 14
export const GRAPH_PAD_X = 11

const LANE_COLORS = [
  'var(--accent-blue)',
  'var(--accent-green)',
  'var(--accent-amber)',
  'var(--accent-purple)',
  '#56b6c2',
  '#e06c75',
]

export interface GraphEdge {
  d: string
  color: string
}

export interface CommitGraphRow {
  commit: GitCommit
  row: number
  lane: number
  color: string
  isMerge: boolean
  isHead: boolean
  hasUnloadedParents: boolean
}

export interface CommitGraphLayout {
  rows: CommitGraphRow[]
  edges: GraphEdge[]
  laneCount: number
  svgWidth: number
  svgHeight: number
  frontierIds: string[]
}

export function splitCommitMessage(message: string | null): { subject: string; body: string } {
  if (!message) return { subject: '(no commit message)', body: '' }
  const normalized = message.replace(/\r\n/g, '\n').trim()
  if (!normalized) return { subject: '(no commit message)', body: '' }
  const newlineIndex = normalized.indexOf('\n')
  if (newlineIndex === -1) return { subject: normalized, body: '' }
  return {
    subject: normalized.slice(0, newlineIndex).trim(),
    body: normalized.slice(newlineIndex + 1).trim(),
  }
}

export function laneX(lane: number): number {
  return GRAPH_PAD_X + lane * GRAPH_LANE_WIDTH
}

export function rowCenterY(row: number): number {
  return row * GRAPH_ROW_HEIGHT + GRAPH_ROW_HEIGHT / 2
}

function laneColor(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length]
}

/**
 * Sorts loaded commits so children always appear before their parents,
 * breaking ties by commit_time descending.
 */
function sortCommitsTopologically(graph: GitCommitGraph, headSha?: string): GitCommit[] {
  const commits = Object.values(graph)
  if (commits.length === 0) return []

  const childCount = new Map<string, number>()
  for (const commit of commits) {
    if (!childCount.has(commit.id)) childCount.set(commit.id, 0)
  }

  for (const commit of commits) {
    for (const parentId of commit.parent_ids) {
      if (parentId in graph) {
        childCount.set(parentId, (childCount.get(parentId) ?? 0) + 1)
      }
    }
  }

  const timeMs = new Map<string, number>()
  for (const commit of commits) {
    const parsed = Date.parse(commit.commit_time)
    timeMs.set(commit.id, Number.isNaN(parsed) ? 0 : parsed)
  }

  const compare = (a: string, b: string) => {
    if (headSha) {
      if (a === headSha) return -1
      if (b === headSha) return 1
    }
    const diff = (timeMs.get(b) ?? 0) - (timeMs.get(a) ?? 0)
    if (diff !== 0) return diff
    return a.localeCompare(b)
  }

  const ready: string[] = []
  for (const [id, count] of childCount.entries()) {
    if (count === 0) ready.push(id)
  }
  ready.sort(compare)

  const ordered: GitCommit[] = []
  const visited = new Set<string>()

  while (ready.length > 0) {
    const id = ready.shift()!
    if (visited.has(id)) continue
    visited.add(id)

    const commit = graph[id]
    if (!commit) continue
    ordered.push(commit)

    let added = false
    for (const parentId of commit.parent_ids) {
      if (!(parentId in graph) || visited.has(parentId)) continue
      const next = (childCount.get(parentId) ?? 1) - 1
      childCount.set(parentId, next)
      if (next <= 0) {
        ready.push(parentId)
        added = true
      }
    }
    if (added) ready.sort(compare)
  }

  // Fallback for any unexpected cycles or disconnected entries
  if (ordered.length < commits.length) {
    const remaining = commits
      .filter((c) => !visited.has(c.id))
      .sort((a, b) => compare(a.id, b.id))
    ordered.push(...remaining)
  }

  return ordered
}

function makeCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  if (x1 === x2) return `M ${x1} ${y1} L ${x2} ${y2}`
  const midY = (y1 + y2) / 2
  return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
}

export function buildCommitGraphLayout(
  graph: GitCommitGraph,
  headSha?: string,
): CommitGraphLayout {
  const ordered = sortCommitsTopologically(graph, headSha)
  if (ordered.length === 0) {
    return {
      rows: [],
      edges: [],
      laneCount: 1,
      svgWidth: GRAPH_PAD_X * 2,
      svgHeight: 0,
      frontierIds: [],
    }
  }

  const lanes: Array<string | null> = []
  const rows: CommitGraphRow[] = []
  const edges: GraphEdge[] = []
  const frontierIds: string[] = []
  let maxLaneIndex = 0

  const findFreeLane = (): number => {
    const emptyIdx = lanes.indexOf(null)
    if (emptyIdx !== -1) return emptyIdx
    lanes.push(null)
    return lanes.length - 1
  }

  for (let r = 0; r < ordered.length; r += 1) {
    const commit = ordered[r]
    const topY = r * GRAPH_ROW_HEIGHT
    const midY = rowCenterY(r)
    const bottomY = (r + 1) * GRAPH_ROW_HEIGHT

    let nodeLane = lanes.indexOf(commit.id)
    if (nodeLane === -1) {
      nodeLane = findFreeLane()
      lanes[nodeLane] = commit.id
    }
    if (nodeLane > maxLaneIndex) maxLaneIndex = nodeLane

    // Draw incoming lines from top edge of this row
    for (let i = 0; i < lanes.length; i += 1) {
      const targetId = lanes[i]
      if (!targetId) continue
      const x = laneX(i)
      if (targetId === commit.id) {
        edges.push({
          d: makeCurvePath(x, topY, laneX(nodeLane), midY),
          color: laneColor(i),
        })
      } else {
        edges.push({
          d: `M ${x} ${topY} L ${x} ${bottomY}`,
          color: laneColor(i),
        })
      }
    }

    // Clear all lanes that were waiting on this commit
    for (let i = 0; i < lanes.length; i += 1) {
      if (lanes[i] === commit.id) lanes[i] = null
    }

    // Route outgoing lines to loaded parents
    const loadedParents = commit.parent_ids.filter((pid) => pid in graph)
    const hasUnloadedParents = commit.parent_ids.some((pid) => !(pid in graph))
    if (hasUnloadedParents) {
      frontierIds.push(commit.id)
    }

    loadedParents.forEach((parentId, pIdx) => {
      const existingLane = lanes.indexOf(parentId)
      if (existingLane !== -1) {
        if (existingLane > maxLaneIndex) maxLaneIndex = existingLane
        edges.push({
          d: makeCurvePath(laneX(nodeLane), midY, laneX(existingLane), bottomY),
          color: laneColor(pIdx === 0 ? nodeLane : existingLane),
        })
        return
      }

      const targetLane =
        pIdx === 0 && lanes[nodeLane] === null ? nodeLane : findFreeLane()
      lanes[targetLane] = parentId
      if (targetLane > maxLaneIndex) maxLaneIndex = targetLane

      edges.push({
        d: makeCurvePath(laneX(nodeLane), midY, laneX(targetLane), bottomY),
        color: laneColor(targetLane),
      })
    })

    // Trim trailing null slots so lane array stays compact
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) {
      lanes.pop()
    }

    rows.push({
      commit,
      row: r,
      lane: nodeLane,
      color: laneColor(nodeLane),
      isMerge: commit.parent_ids.length > 1,
      isHead: headSha ? commit.id === headSha : r === 0,
      hasUnloadedParents,
    })
  }

  const laneCount = maxLaneIndex + 1
  return {
    rows,
    edges,
    laneCount,
    svgWidth: Math.max(GRAPH_PAD_X * 2 + maxLaneIndex * GRAPH_LANE_WIDTH, 28),
    svgHeight: ordered.length * GRAPH_ROW_HEIGHT,
    frontierIds,
  }
}
