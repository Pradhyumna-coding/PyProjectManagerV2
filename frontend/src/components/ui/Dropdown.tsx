import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export interface DropdownOption<T extends string = string> {
  value: T
  label: string
  icon?: React.ReactNode
  description?: string
  danger?: boolean
}

interface DropdownProps<T extends string = string> {
  value: T
  options: DropdownOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  align?: 'left' | 'right'
  fullWidth?: boolean
  className?: string
  ariaLabel?: string
}

export function Dropdown<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  size = 'md',
  align = 'left',
  fullWidth = true,
  className = '',
  ariaLabel,
}: DropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selected = options.find((opt) => opt.value === value)

  useEffect(() => {
    if (!open) return
    const onDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const height = size === 'sm' ? 26 : 30
  const fontSize = size === 'sm' ? 11.5 : 12.5

  return (
    <div
      ref={containerRef}
      className={`dropdown-anchor ${className}`}
      style={{ width: fullWidth ? '100%' : 'auto', display: fullWidth ? 'block' : 'inline-block' }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 7,
          width: '100%',
          height,
          padding: size === 'sm' ? '0 7px 0 8px' : '0 8px 0 10px',
          background: 'var(--bg-input)',
          border: `1px solid ${open ? 'var(--border-focus)' : 'var(--border-subtle)'}`,
          borderRadius: 'var(--radius-md)',
          color: selected ? 'var(--text-bright)' : 'var(--text-muted)',
          fontSize,
          transition: 'border-color 110ms ease, background-color 110ms ease',
          cursor: disabled ? 'not-allowed' : 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
          {selected?.icon && (
            <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
              {selected.icon}
            </span>
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          size={size === 'sm' ? 12 : 13}
          style={{
            color: 'var(--text-muted)',
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 120ms ease',
          }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`dropdown-menu ${align === 'left' ? 'left' : ''}`}
          style={{
            minWidth: fullWidth ? '100%' : 168,
            maxHeight: 240,
            overflowY: 'auto',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.42)',
            padding: 4,
            zIndex: 1100,
          }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`dropdown-item ${opt.danger ? 'danger' : ''}`}
                style={{
                  justifyContent: 'space-between',
                  padding: size === 'sm' ? '5px 7px' : '6px 8px',
                  fontSize,
                  background: isSelected ? 'var(--bg-active-muted)' : undefined,
                  color: opt.danger
                    ? '#eb8484'
                    : isSelected
                      ? 'var(--text-bright)'
                      : 'var(--text-primary)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  {opt.icon && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                      {opt.icon}
                    </span>
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {opt.label}
                  </span>
                </span>
                {isSelected && <Check size={12} style={{ color: 'var(--accent-blue)', flexShrink: 0 }} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
