import { useState } from 'react'
import { createTask, notifyTaskPerson, updateTask } from '../lib/firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { PRIORITIES, TASK_STATUSES } from '../lib/workflow.js'
import Modal from './Modal.jsx'

const emptyTask = { title: '', description: '', project_id: '', assigned_to: '', due_date: '', priority: 'medium', status: 'todo', labelsText: '', subtasksText: '' }

export default function TaskComposer({ onClose, onCreated, projects = [], members = [], task = null }) {
  const { user } = useAuth()
  const [form, setForm] = useState(() => task ? {
    ...emptyTask,
    ...task,
    project_id: task.project_id ?? '',
    assigned_to: task.assigned_to ?? '',
    due_date: task.due_date ?? '',
    labelsText: (task.labels ?? []).join(', '),
    subtasksText: (task.subtasks ?? []).map((subtask) => subtask.title).join('\n'),
  } : emptyTask)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      project_id: form.project_id || null,
      assigned_to: form.assigned_to || null,
      due_date: form.due_date || null,
      priority: form.priority,
      status: form.status,
      labels: [...new Set(form.labelsText.split(',').map((label) => label.trim()).filter(Boolean))].slice(0, 10),
      subtasks: [...new Set(form.subtasksText.split('\n').map((title) => title.trim()).filter(Boolean))].slice(0, 30).map((title, index) => {
        const existing = task?.subtasks?.find((item) => item.title === title)
        return { id: existing?.id || `${user.uid}-${Date.now()}-${index}`, title, done: existing?.done ?? false }
      }),
    }
    try {
      if (task) {
        await updateTask(task.id, payload)
        if (payload.assigned_to && payload.assigned_to !== task.assigned_to) {
          await notifyTaskPerson(payload.assigned_to, user.uid, task.id, `You have been assigned a task: ${payload.title}`)
        }
      } else {
        const created = await createTask({ ...payload, created_by: user.uid })
        if (payload.assigned_to) {
          await notifyTaskPerson(payload.assigned_to, user.uid, created.id, `You have been assigned a task: ${payload.title}`)
        }
      }
      await onCreated?.()
      onClose()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={task ? 'Edit task details' : 'Give good work a starting point.'} eyebrow={task ? 'TASK DETAILS' : 'NEW TASK'} onClose={onClose}>
      <form className="form-stack modal-form" onSubmit={handleSubmit}>
        <label>Task name<input autoFocus value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="What needs to move forward?" maxLength={140} required /></label>
        <label>Details <span className="optional">Optional</span><textarea value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Add a little context for your teammate" rows={3} maxLength={3000} /></label>
        <label>Labels <span className="optional">Optional · comma separated, up to 10</span><input value={form.labelsText} onChange={(e) => update('labelsText', e.target.value)} placeholder="design, launch, research" maxLength={240} /></label>
        <label>Subtasks <span className="optional">Optional · one item per line</span><textarea value={form.subtasksText} onChange={(e) => update('subtasksText', e.target.value)} placeholder={'Draft outline\nReview with the team'} rows={3} maxLength={1800} /></label>
        <div className="form-grid">
          <label>Project<select value={form.project_id} onChange={(e) => update('project_id', e.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label>Assignee<select value={form.assigned_to} onChange={(e) => update('assigned_to', e.target.value)}><option value="">Unassigned</option>{members.filter((member) => member.approval_status === 'approved').map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select></label>
        </div>
        <div className="form-grid">
          <label>Due date<input type="date" value={form.due_date} onChange={(e) => update('due_date', e.target.value)} /></label>
          <label>Priority<select value={form.priority} onChange={(e) => update('priority', e.target.value)}>{PRIORITIES.map((priority) => <option key={priority.id} value={priority.id}>{priority.label}</option>)}</select></label>
        </div>
        {task && <label>Workflow stage<select value={form.status} onChange={(e) => update('status', e.target.value)}>{TASK_STATUSES.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}</select></label>}
        {error && <div className="form-message error-message">{error}</div>}
        <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button></div>
      </form>
    </Modal>
  )
}
