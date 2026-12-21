export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function extractGitHubLabel(url: string): string {
  try {
    const parsed = new URL(url)
    const clean = parsed.pathname.replace(/^\/+|\.git$/g, '')
    return clean || parsed.hostname
  } catch {
    return url
  }
}

export function getAvatarColor(seed: string): string {
  const palette = ['#3d5a80', '#5c4d7d', '#3e6b5c', '#7a523e', '#4c5f7a', '#6b4e71', '#4a6b53']
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return palette[Math.abs(hash) % palette.length]
}
