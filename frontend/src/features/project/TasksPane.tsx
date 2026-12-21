import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckSquare, Plus } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { fetchProjectTasks, updateTask } from '../../api/tasks'
import { Dropdown } from '../../components/ui/Dropdown'
import { useToast } from '../../context/ToastContext'
import { getDisplayUsername, useUsersCache } from '../../hooks/useUsersCache'
import type { Task, TaskPriority, TaskStatus } from '../../types/task'
import type { User } from '../../types/user'
import {
  PRIORITY_FILTER_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_FILTER_OPTIONS,
  STATUS_OPTIONS,
} from '../tasks/taskOptions'
import { TaskFormModal } from './TaskFormModal'

interface TasksPaneProps {
  projectId: string
  projectSlug: string
  assignableUsers: User[]
}

export function TasksPane({ projectId, projectSlug, assignableUsers }: TasksPaneProps) {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const [modalTask, setModalTask] = useState<Task | null | 'new'>(null)
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all')
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all')

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['project-tasks', projectSlug],
    queryFn: () => fetchProjectTasks(projectSlug, { limit: 50 }),
  })

  const filteredTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false
        return true
      }),
    [tasks, statusFilter, priorityFilter],
  )

  const userIds = useMemo(
    () => tasks.flatMap((t) => [t.created_by, t.assigned_to]),
    [tasks],
  )
  const usersCache = useUsersCache(userIds)

  const patchMutation = useMutation({
    mutationFn: ({
      taskId,
      patch,
    }: {
      taskId: string
      patch: { status?: TaskStatus; priority?: TaskPriority }
    }) => updateTask(projectSlug, taskId, patch),
    onMutate: async ({ taskId, patch }) => {
      await queryClient.cancelQueries({ queryKey: ['project-tasks', projectSlug] })
      const previous = queryClient.getQueryData<Task[]>(['project-tasks', projectSlug])
      queryClient.setQueryData<Task[]>(['project-tasks', projectSlug], (old = []) =>
        old.map((t) => (t.task_id === taskId ? { ...t, ...patch } : t)),
      )
      return { previous }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['project-tasks', projectSlug], ctx.previous)
      notify(getApiErrorMessage(err, 'Could not update task'), 'error')
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['project-tasks', projectSlug] })
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
    },
  })

  return (
    <aside className="ide-island" style={{ width: 312, flexShrink: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 38,
          padding: '0 10px 0 12px',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <CheckSquare size={14} className="muted" />
          <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-bright)' }}>
            Project Tasks
          </span>
          <span className="badge mono">{filteredTasks.length}</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setModalTask('new')}
        >
          <Plus size={12} />
          Task
        </button>
      </div>

      {/* Filter row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 6,
          padding: '7px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-canvas)',
          flexShrink: 0,
        }}
      >
        <Dropdown
          value={statusFilter}
          options={STATUS_FILTER_OPTIONS}
          onChange={setStatusFilter}
          size="sm"
          ariaLabel="Filter by status"
        />
        <Dropdown
          value={priorityFilter}
          options={PRIORITY_FILTER_OPTIONS}
          onChange={setPriorityFilter}
          size="sm"
          ariaLabel="Filter by priority"
        />
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {isLoading ? (
          <div className="muted" style={{ padding: 14, fontSize: 12 }}>
            Loading tasks...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 14px' }}>
            <div style={{ fontSize: 12.5 }}>
              {tasks.length === 0 ? 'No tasks yet' : 'No matching tasks'}
            </div>
            {tasks.length === 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalTask('new')}
              >
                <Plus size={12} />
                Create first task
              </button>
            )}
          </div>
        ) : (
          filteredTasks.map((task) => (
            <div
              key={task.task_id}
              style={{
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 10px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: 'var(--text-bright)',
                  lineHeight: 1.35,
                  cursor: 'pointer',
                }}
                onClick={() => setModalTask(task)}
              >
                {task.title}
              </div>

              <div
                className="muted"
                style={{
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  cursor: 'pointer',
                }}
                onClick={() => setModalTask(task)}
              >
                {task.description}
              </div>

              {/* Side-by-side Status & Priority dropdowns */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <Dropdown
                  value={task.status}
                  options={STATUS_OPTIONS}
                  size="sm"
                  onChange={(status) =>
                    patchMutation.mutate({ taskId: task.task_id, patch: { status } })
                  }
                  ariaLabel={`Status for ${task.title}`}
                />
                <Dropdown
                  value={task.priority}
                  options={PRIORITY_OPTIONS}
                  size="sm"
                  align="right"
                  onChange={(priority) =>
                    patchMutation.mutate({ taskId: task.task_id, patch: { priority } })
                  }
                  ariaLabel={`Priority for ${task.title}`}
                />
              </div>

              <div
                className="muted"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  paddingTop: 2,
                }}
              >
                <span>By: <span className="mono">{getDisplayUsername(task.created_by, usersCache)}</span></span>
                <span>To: <span className="mono">{getDisplayUsername(task.assigned_to, usersCache)}</span></span>
              </div>
            </div>
          ))
        )}
      </div>

      {modalTask && (
        <TaskFormModal
          projectId={projectId}
          projectSlug={projectSlug}
          task={modalTask === 'new' ? null : modalTask}
          assignableUsers={assignableUsers}
          onClose={() => setModalTask(null)}
        />
      )}
    </aside>
  )
}
