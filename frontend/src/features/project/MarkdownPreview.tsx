import { useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'

/**
 * Obsidian allows `$$...$$` display math directly adjacent to text lines
 * without blank lines. remark-math requires blank lines to treat `$$...$$`
 * as a centered block equation (`.katex-display`), otherwise it renders inline.
 * This lightweight pass ensures `$$...$$` renders centered on its own line
 * while keeping single `$...$` strictly inline, skipping fenced code blocks.
 */
function normalizeDisplayMath(markdown: string): string {
  const parts = markdown.split(/(```[\s\S]*?```)/g)
  return parts
    .map((part, idx) => {
      // Odd indices are fenced code blocks — leave untouched
      if (idx % 2 === 1) return part
      return part.replace(/\$\$([\s\S]+?)\$\$/g, (_match, expr: string) => {
        const trimmed = expr.trim()
        return `\n\n$$\n${trimmed}\n$$\n\n`
      })
    })
    .join('')
}

export function MarkdownPreview({ content }: { content: string }) {
  const processed = useMemo(() => normalizeDisplayMath(content), [content])

  return (
    <div className="md-preview" style={{ padding: '18px 26px', maxWidth: 820 }}>
      <style>{`
        .md-preview { color: var(--text-primary); line-height: 1.65; font-size: 13.5px; }
        .md-preview h1, .md-preview h2, .md-preview h3 { color: var(--text-bright); margin: 1.2em 0 0.5em; font-weight: 600; }
        .md-preview h1 { font-size: 1.5em; padding-bottom: 6px; border-bottom: 1px solid var(--border-subtle); }
        .md-preview h2 { font-size: 1.22em; padding-bottom: 4px; border-bottom: 1px solid var(--border-subtle); }
        .md-preview h3 { font-size: 1.05em; }
        .md-preview p { margin: 0.65em 0; }
        .md-preview a { color: #6ea0f7; text-decoration: underline; }
        .md-preview code { font-family: var(--font-mono); font-size: 12px; background: var(--bg-surface); padding: 1px 5px; border-radius: 3px; color: var(--text-bright); }
        .md-preview pre { background: var(--bg-canvas); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 12px 14px; overflow-x: auto; }
        .md-preview pre code { background: transparent; padding: 0; }
        .md-preview ul, .md-preview ol { padding-left: 20px; }
        .md-preview blockquote { margin: 0.8em 0; padding: 2px 12px; border-left: 3px solid var(--border-strong); color: var(--text-muted); }
        .md-preview table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: 12.5px; }
        .md-preview th, .md-preview td { border: 1px solid var(--border-subtle); padding: 6px 10px; text-align: left; }
        .md-preview th { background: var(--bg-surface); color: var(--text-bright); }
        .md-preview .katex { color: var(--text-bright); font-size: 1.03em; }
        .md-preview .katex-display { display: block; text-align: center; overflow-x: auto; overflow-y: hidden; margin: 1em 0; padding: 4px 0; }
      `}</style>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[rehypeKatex]}
      >
        {processed}
      </ReactMarkdown>
    </div>
  )
}
