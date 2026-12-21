import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock,
  Minus,
} from 'lucide-react'
import type { DropdownOption } from '../../components/ui/Dropdown'
import type { TaskPriority, TaskStatus } from '../../types/task'

export const STATUS_OPTIONS: DropdownOption<TaskStatus>[] = [
  {
    value: 'not_started',
    label: 'Todo',
    icon: <Circle size={12} style={{ color: 'var(--text-muted)' }} />,
  },
  {
    value: 'in_progress',
    label: 'In Progress',
    icon: <Clock size={12} style={{ color: 'var(--accent-amber)' }} />,
  },
  {
    value: 'completed',
    label: 'Done',
    icon: <CheckCircle2 size={12} style={{ color: 'var(--accent-green)' }} />,
  },
]

export const STATUS_FILTER_OPTIONS: DropdownOption<TaskStatus | 'all'>[] = [
  { value: 'all', label: 'All status' },
  ...STATUS_OPTIONS,
]

export const PRIORITY_OPTIONS: DropdownOption<TaskPriority>[] = [
  {
    value: 'high',
    label: 'High',
    icon: <ArrowUp size={12} style={{ color: 'var(--accent-red)' }} />,
  },
  {
    value: 'medium',
    label: 'Medium',
    icon: <Minus size={12} style={{ color: 'var(--accent-amber)' }} />,
  },
  {
    value: 'low',
    label: 'Low',
    icon: <ArrowDown size={12} style={{ color: 'var(--accent-green)' }} />,
  },
]

export const PRIORITY_FILTER_OPTIONS: DropdownOption<TaskPriority | 'all'>[] = [
  {
    value: 'all',
    label: 'All priority',
    icon: <AlertCircle size={12} style={{ color: 'var(--text-muted)' }} />,
  },
  ...PRIORITY_OPTIONS,
]
