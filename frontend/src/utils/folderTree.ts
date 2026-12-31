import type { FolderItem, FolderNode, FolderTree } from '../types/folders'

export function genId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export interface FlatFolderRef {
  id: string
  name: string
  path: string
  depth: number
  node: FolderNode
}

export function flattenFolders(root: FolderNode): FlatFolderRef[] {
  const result: FlatFolderRef[] = []

  const walk = (node: FolderNode, parentPath: string, depth: number) => {
    const path = depth === 0 ? 'Workspace (root)' : parentPath ? `${parentPath} / ${node.name}` : node.name
    result.push({ id: node.id, name: node.name, path, depth, node })
    for (const child of node.folders) {
      walk(child, depth === 0 ? '' : path, depth + 1)
    }
  }

  walk(root, '', 0)
  return result
}

export function isProjectFolderItem(item: FolderItem): item is Extract<FolderItem, { project_id: string }> {
  return item.type !== 'external'
}

export function getItemKey(item: FolderItem): string {
  return isProjectFolderItem(item) ? `project:${item.project_id}` : `external:${item.id}`
}

export function getFolderIdsContainingItem(root: FolderNode, itemKey: string): Set<string> {
  const found = new Set<string>()
  const walk = (node: FolderNode) => {
    if (node.items.some((it) => getItemKey(it) === itemKey)) {
      found.add(node.id)
    }
    node.folders.forEach(walk)
  }
  walk(root)
  return found
}

export function collectAllLinkedInternalIds(root: FolderNode): Set<string> {
  const ids = new Set<string>()
  const walk = (node: FolderNode) => {
    for (const item of node.items) {
      if (isProjectFolderItem(item)) ids.add(item.project_id)
    }
    node.folders.forEach(walk)
  }
  walk(root)
  return ids
}

export function collectUniqueExternalItems(root: FolderNode): Extract<FolderItem, { type: 'external' }>[] {
  const map = new Map<string, Extract<FolderItem, { type: 'external' }>>()
  const walk = (node: FolderNode) => {
    for (const item of node.items) {
      if (item.type === 'external' && !map.has(item.id)) {
        map.set(item.id, item)
      }
    }
    node.folders.forEach(walk)
  }
  walk(root)
  return Array.from(map.values())
}

export function countFolderLinks(node: FolderNode): number {
  let count = node.items.length
  for (const child of node.folders) {
    count += countFolderLinks(child)
  }
  return count
}

export function addFolder(tree: FolderTree, parentId: string, name: string): FolderTree {
  const newFolder: FolderNode = {
    id: genId('fld'),
    name: name.trim(),
    items: [],
    folders: [],
  }

  const walk = (node: FolderNode): FolderNode => {
    if (node.id === parentId) {
      return { ...node, folders: [...node.folders, newFolder] }
    }
    return { ...node, folders: node.folders.map(walk) }
  }

  return { root: walk(tree.root) }
}

export function renameFolder(tree: FolderTree, folderId: string, newName: string): FolderTree {
  const walk = (node: FolderNode): FolderNode => {
    if (node.id === folderId) {
      return { ...node, name: newName.trim() }
    }
    return { ...node, folders: node.folders.map(walk) }
  }
  return { root: walk(tree.root) }
}

export function deleteFolder(tree: FolderTree, folderId: string): FolderTree {
  if (folderId === tree.root.id) return tree
  const walk = (node: FolderNode): FolderNode => ({
    ...node,
    folders: node.folders.filter((f) => f.id !== folderId).map(walk),
  })
  return { root: walk(tree.root) }
}

export function setItemFolders(
  tree: FolderTree,
  item: FolderItem,
  targetFolderIds: Set<string>,
): FolderTree {
  const key = getItemKey(item)

  const walk = (node: FolderNode): FolderNode => {
    const filtered = node.items.filter((it) => getItemKey(it) !== key)
    const shouldInclude = targetFolderIds.has(node.id)
    return {
      ...node,
      items: shouldInclude ? [...filtered, item] : filtered,
      folders: node.folders.map(walk),
    }
  }

  return { root: walk(tree.root) }
}

export function removeItemFromFolder(
  tree: FolderTree,
  folderId: string,
  itemKey: string,
): FolderTree {
  const walk = (node: FolderNode): FolderNode => {
    if (node.id === folderId) {
      return {
        ...node,
        items: node.items.filter((it) => getItemKey(it) !== itemKey),
      }
    }
    return { ...node, folders: node.folders.map(walk) }
  }
  return { root: walk(tree.root) }
}

export function addExternalItem(
  tree: FolderTree,
  targetFolderId: string,
  item: Extract<FolderItem, { type: 'external' }>,
): FolderTree {
  const walk = (node: FolderNode): FolderNode => {
    if (node.id === targetFolderId) {
      return { ...node, items: [...node.items, item] }
    }
    return { ...node, folders: node.folders.map(walk) }
  }
  return { root: walk(tree.root) }
}
