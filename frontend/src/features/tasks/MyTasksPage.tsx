import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getApiErrorMessage } from '../../api/client'
import { fetchProjects } from '../../api/projects'
import { fetchUserTasks, updateTask } from '../../api/tasks'
import { AppShell } from '../../components/ide/AppShell'
import { Dropdown } from '../../components/ui/Dropdown'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { getDisplayUsername, useUsersCache } from '../../hooks/useUsersCache'
import type { ProjectRead } from '../../types/project'
import type { Task, TaskPriority, TaskStatus } from '../../types/task'
import { formatRelativeTime } from '../../utils/time'
import { TaskFormModal } from '../project/TaskFormModal'
import {
  PRIORITY_FILTER_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from './taskOptions'

export function MyTasksPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuth()
  const { notify } = useToast()

  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all')
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all')
  const [createdOnly, setCreatedOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['my-tasks', statusFilter, priorityFilter, createdOnly],
    queryFn: () =>
      fetchUserTasks({
        status: statusFilter === 'all' ? undefined : statusFilter,
        priority: priorityFilter === 'all' ? undefined : priorityFilter,
        createdOnly,
        limit: 50,
      }),
  })

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchProjects({ limit: 50 }),
  })

  const projectById = useMemo(() => {
    const map = new Map<string, ProjectRead>()
    projects.forEach((p) => map.set(p.project_id, p))
    return map
  }, [projects])

  const userIds = useMemo(
    () => tasks.flatMap((t) => [t.created_by, t.assigned_to]),
    [tasks],
  )
  const usersCache = useUsersCache(userIds)

  const assignableUsers = useMemo(() => {
    const list = Array.from(usersCache.values())
    if (currentUser && !list.some((u) => u.user_id === currentUser.user_id)) {
      return [currentUser, ...list]
    }
    return list
  }, [usersCache, currentUser])

  const patchMutation = useMutation({
    mutationFn: ({
      slug,
      taskId,
      patch,
    }: {
      slug: string
      taskId: string
      patch: { status?: TaskStatus; priority?: TaskPriority }
    }) => updateTask(slug, taskId, patch),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project-tasks', vars.slug] })
    },
    onError: (err) => notify(getApiErrorMessage(err, 'Could not update task'), 'error'),
  })

  const visible = tasks.filter((t) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    const proj = projectById.get(t.project_id)
    return (
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      (proj?.slug.toLowerCase().includes(q) ?? false)
    )
  })

  const editingProject = editingTask ? projectById.get(editingTask.project_id) : undefined

  return (
    <AppShell
      searchValue={search}
      onSearchChange={setSearch}
      statusLeft={<span>Tasks</span>}
      statusRight={<span className="mono">{visible.length} tasks</span>}
    >
      <section className="ide-island ide-island-full">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--text-bright)' }}>
              My Tasks
            </h1>
            <div className="segmented">
              {(['all', 'not_started', 'in_progress', 'completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`segmented-item ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'all'
                    ? 'All'
                    : st === 'not_started'
                      ? 'Todo'
                      : st === 'in_progress'
                        ? 'In Progress'
                        : 'Done'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 136 }}>
              <Dropdown
                value={priorityFilter}
                options={PRIORITY_FILTER_OPTIONS}
                onChange={setPriorityFilter}
                size="sm"
                align="right"
                ariaLabel="Filter by priority"
              />
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={createdOnly}
                onChange={(e) => setCreatedOnly(e.target.checked)}
                style={{ accentColor: 'var(--accent-blue)' }}
              />
              Created by me
            </label>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {isLoading ? (
            <div className="empty-state">Loading tasks...</div>
          ) : visible.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-title">No tasks found</div>
              <div>Tasks assigned to you across your projects will appear here.</div>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr
                  style={{
                    textAlign: 'left',
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--bg-canvas)',
                  }}
                >
                  <th style={{ padding: '8px 16px', fontWeight: 500 }}>Task</th>
                  <th style={{ padding: '8px 10px', fontWeight: 500 }}>Project</th>
                  <th style={{ padding: '8px 10px', fontWeight: 500, width: 130 }}>Status</th>
                  <th style={{ padding: '8px 10px', fontWeight: 500, width: 120 }}>Priority</th>
                  <th style={{ padding: '8px 10px', fontWeight: 500 }}>By</th>
                  <th style={{ padding: '8px 16px', fontWeight: 500, textAlign: 'right' }}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((task) => {
                  const proj = projectById.get(task.project_id)
                  return (
                    <tr
                      key={task.task_id}
                      style={{ borderBottom: '1px solid var(--border-subtle)' }}
                      className="task-row"
                    >
                      <td
                        style={{ padding: '9px 16px', cursor: proj ? 'pointer' : 'default' }}
                        onClick={() => proj && setEditingTask(task)}
                      >
                        <div style={{ fontWeight: 500, color: 'var(--text-bright)' }}>{task.title}</div>
                        <div className="muted" style={{ fontSize: 11.5 }}>{task.description}</div>
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        {proj ? (
                          <button
                            type="button"
                            className="mono"
                            style={{ color: '#79a7ff', fontSize: 12 }}
                            onClick={() => navigate(`/projects/${proj.slug}`)}
                          >
                            {proj.slug}
                          </button>
                        ) : (
                          <span className="muted mono">{task.project_id.slice(0, 8)}</span>
                        )}
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <Dropdown
                          value={task.status}
                          options={STATUS_OPTIONS}
                          size="sm"
                          disabled={!proj}
                          onChange={(status) =>
                            proj &&
                            patchMutation.mutate({
                              slug: proj.slug,
                              taskId: task.task_id,
                              patch: { status },
                            })
                          }
                          ariaLabel={`Status for ${task.title}`}
                        />
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <Dropdown
                          value={task.priority}
                          options={PRIORITY_OPTIONS}
                          size="sm"
                          disabled={!proj}
                          onChange={(priority) =>
                            proj &&
                            patchMutation.mutate({
                              slug: proj.slug,
                              taskId: task.task_id,
                              patch: { priority },
                            })
                          }
                          ariaLabel={`Priority for ${task.title}`}
                        />
                      </td>
                      <td className="mono muted" style={{ padding: '9px 10px', fontSize: 12 }}>
                        {getDisplayUsername(task.created_by, usersCache)}
                      </td>
                      <td className="muted" style={{ padding: '9px 16px', textAlign: 'right', fontSize: 12 }}>
                        {formatRelativeTime(task.updated_at)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <style>{`.task-row:hover { background: rgba(255,255,255,0.02); }`}</style>
      </section>

      {editingTask && editingProject && (
        <TaskFormModal
          projectId={editingProject.project_id}
          projectSlug={editingProject.slug}
          task={editingTask}
          assignableUsers={assignableUsers}
          onClose={() => setEditingTask(null)}
        />
      )}
    </AppShell>
  )
}
