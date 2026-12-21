import { useMemo } from 'react'
import hljs from 'highlight.js'
import { detectLanguage } from '../../utils/language'

interface CodeViewerProps {
  content: string
  filePath: string
  rawMode?: boolean
}

export function CodeViewer({ content, filePath, rawMode = false }: CodeViewerProps) {
  const lang = detectLanguage(filePath)
  const lines = useMemo(() => content.split(/\r?\n/), [content])

  const highlightedHtml = useMemo(() => {
    if (rawMode || lang.hljs === 'plaintext') return null
    try {
      if (hljs.getLanguage(lang.hljs)) {
        return hljs.highlight(content, { language: lang.hljs, ignoreIllegals: true }).value
      }
      return hljs.highlightAuto(content).value
    } catch {
      return null
    }
  }, [content, lang.hljs, rawMode])

  if (rawMode) {
    return (
      <pre
        className="mono"
        style={{
          margin: 0,
          padding: '12px 16px',
          fontSize: 12.5,
          lineHeight: 1.6,
          color: 'var(--text-primary)',
          overflow: 'auto',
          whiteSpace: 'pre',
        }}
      >
        {content}
      </pre>
    )
  }

  return (
    <div style={{ display: 'flex', fontFamily: 'var(--font-mono)', fontSize: 12.5, lineHeight: 1.62, padding: '10px 0' }}>
      <div
        aria-hidden="true"
        style={{
          userSelect: 'none',
          textAlign: 'right',
          padding: '0 14px 0 12px',
          minWidth: 46,
          color: 'var(--text-dim)',
          fontVariantNumeric: 'tabular-nums',
          flexShrink: 0,
        }}
      >
        {lines.map((_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <pre
        style={{
          margin: 0,
          paddingRight: 20,
          flex: 1,
          overflowX: 'auto',
          whiteSpace: 'pre',
          color: 'var(--text-primary)',
        }}
      >
        {highlightedHtml !== null ? (
          <code className={`hljs language-${lang.hljs}`} dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
        ) : (
          <code>{content}</code>
        )}
      </pre>
    </div>
  )
}
