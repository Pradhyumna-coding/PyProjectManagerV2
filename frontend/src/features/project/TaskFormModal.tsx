import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2, User as UserIcon } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client'
import { createTask, deleteTask, updateTask } from '../../api/tasks'
import { Dropdown } from '../../components/ui/Dropdown'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../context/ToastContext'
import type { Task, TaskPriority, TaskStatus } from '../../types/task'
import type { User } from '../../types/user'
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '../tasks/taskOptions'

interface TaskFormModalProps {
  projectId: string
  projectSlug: string
  task?: Task | null
  assignableUsers: User[]
  onClose: () => void
}

export function TaskFormModal({
  projectId,
  projectSlug,
  task,
  assignableUsers,
  onClose,
}: TaskFormModalProps) {
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const isEditing = Boolean(task)

  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'not_started')
  const [assignedTo, setAssignedTo] = useState<string>(task?.assigned_to ?? '')
  const [error, setError] = useState<string | null>(null)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['project-tasks', projectSlug] })
    queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createTask(projectSlug, {
        project_id: projectId,
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        assigned_to: assignedTo || null,
      }),
    onSuccess: () => {
      invalidate()
      notify('Task created', 'success')
      onClose()
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not create task')),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      updateTask(projectSlug, task!.task_id, {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        assigned_to: assignedTo || undefined,
      }),
    onSuccess: () => {
      invalidate()
      notify('Task updated', 'success')
      onClose()
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not update task')),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteTask(projectSlug, task!.task_id),
    onSuccess: () => {
      invalidate()
      notify('Task deleted', 'info')
      onClose()
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Could not delete task')),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!title.trim() || !description.trim()) {
      setError('Title and description are required.')
      return
    }
    if (isEditing) updateMutation.mutate()
    else createMutation.mutate()
  }

  const busy = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending

  const assigneeOptions = [
    { value: '', label: 'Unassigned', icon: <UserIcon size={12} className="muted" /> },
    ...assignableUsers.map((u) => ({
      value: u.user_id,
      label: `${u.username} (${u.fullname})`,
      icon: <UserIcon size={12} className="muted" />,
    })),
  ]

  return (
    <Modal
      title={isEditing ? 'Edit task' : 'New task'}
      onClose={onClose}
      footer={
        <>
          {isEditing && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={() => deleteMutation.mutate()}
              disabled={busy}
            >
              <Trash2 size={13} />
              Delete
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={busy}>
            {isEditing ? 'Save changes' : 'Create task'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {error && <div className="alert alert-error">{error}</div>}

        <label className="field">
          <span className="field-label">Title</span>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            placeholder="Add unit tests for login flow"
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Description</span>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={isEditing ? 1000 : 100}
            placeholder="Short summary of what needs to be done"
            required
          />
          {!isEditing && (
            <span className="field-hint">{description.length}/100 characters</span>
          )}
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="field">
            <span className="field-label">Status</span>
            <Dropdown
              value={status}
              options={STATUS_OPTIONS}
              onChange={setStatus}
              ariaLabel="Task status"
            />
          </div>

          <div className="field">
            <span className="field-label">Priority</span>
            <Dropdown
              value={priority}
              options={PRIORITY_OPTIONS}
              onChange={setPriority}
              ariaLabel="Task priority"
            />
          </div>
        </div>

        <div className="field">
          <span className="field-label">Assignee</span>
          <Dropdown
            value={assignedTo}
            options={assigneeOptions}
            onChange={setAssignedTo}
            ariaLabel="Assignee"
          />
        </div>
      </form>
    </Modal>
  )
}
