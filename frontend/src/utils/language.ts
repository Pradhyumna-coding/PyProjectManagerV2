interface LangInfo {
  hljs: string
  label: string
}

const EXT_MAP: Record<string, LangInfo> = {
  py: { hljs: 'python', label: 'Python' },
  pyi: { hljs: 'python', label: 'Python Stub' },
  ts: { hljs: 'typescript', label: 'TypeScript' },
  tsx: { hljs: 'typescript', label: 'TypeScript JSX' },
  js: { hljs: 'javascript', label: 'JavaScript' },
  jsx: { hljs: 'javascript', label: 'JavaScript JSX' },
  mjs: { hljs: 'javascript', label: 'JavaScript' },
  cjs: { hljs: 'javascript', label: 'JavaScript' },
  json: { hljs: 'json', label: 'JSON' },
  md: { hljs: 'markdown', label: 'Markdown' },
  mdx: { hljs: 'markdown', label: 'Markdown' },
  html: { hljs: 'xml', label: 'HTML' },
  htm: { hljs: 'xml', label: 'HTML' },
  xml: { hljs: 'xml', label: 'XML' },
  svg: { hljs: 'xml', label: 'SVG' },
  css: { hljs: 'css', label: 'CSS' },
  scss: { hljs: 'scss', label: 'SCSS' },
  yml: { hljs: 'yaml', label: 'YAML' },
  yaml: { hljs: 'yaml', label: 'YAML' },
  toml: { hljs: 'ini', label: 'TOML' },
  ini: { hljs: 'ini', label: 'INI' },
  cfg: { hljs: 'ini', label: 'Config' },
  sh: { hljs: 'bash', label: 'Shell' },
  bash: { hljs: 'bash', label: 'Bash' },
  zsh: { hljs: 'bash', label: 'Shell' },
  ps1: { hljs: 'powershell', label: 'PowerShell' },
  sql: { hljs: 'sql', label: 'SQL' },
  rs: { hljs: 'rust', label: 'Rust' },
  go: { hljs: 'go', label: 'Go' },
  java: { hljs: 'java', label: 'Java' },
  kt: { hljs: 'kotlin', label: 'Kotlin' },
  c: { hljs: 'c', label: 'C' },
  h: { hljs: 'c', label: 'C Header' },
  cpp: { hljs: 'cpp', label: 'C++' },
  hpp: { hljs: 'cpp', label: 'C++ Header' },
  dockerfile: { hljs: 'dockerfile', label: 'Dockerfile' },
  env: { hljs: 'ini', label: 'Env' },
  txt: { hljs: 'plaintext', label: 'Plain Text' },
}

export function detectLanguage(filePath: string): LangInfo {
  const fileName = filePath.split('/').pop()?.toLowerCase() ?? ''
  if (fileName === 'dockerfile') return EXT_MAP.dockerfile
  if (fileName === 'makefile') return { hljs: 'makefile', label: 'Makefile' }
  if (fileName.startsWith('.env')) return EXT_MAP.env
  const dotIdx = fileName.lastIndexOf('.')
  if (dotIdx === -1) return { hljs: 'plaintext', label: 'Plain Text' }
  const ext = fileName.slice(dotIdx + 1)
  return EXT_MAP[ext] ?? { hljs: 'plaintext', label: ext.toUpperCase() }
}

export function isMarkdownFile(filePath: string): boolean {
  const lower = filePath.toLowerCase()
  return lower.endsWith('.md') || lower.endsWith('.mdx')
}
