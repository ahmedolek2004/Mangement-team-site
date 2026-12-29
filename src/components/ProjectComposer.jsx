import { useState } from 'react'
import { createProject, updateProject } from '../lib/firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import Modal from './Modal.jsx'

const PROJECT_COLORS = ['#52b7a8', '#6689dc', '#d49253', '#9b7bd1', '#d46f76']
const emptyProject = { name: '', description: '', color: PROJECT_COLORS[0], status: 'active', start_date: '', due_date: '' }

export default function ProjectComposer({ onClose, onCreated, project = null }) {
  const { user } = useAuth()
  const [form, setForm] = useState(() => project
    ? { ...emptyProject, ...project, start_date: project.start_date ?? '', due_date: project.due_date ?? '' }
    : emptyProject)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const isEditing = Boolean(project)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      color: form.color,
      start_date: form.start_date || null,
      due_date: form.due_date || null,
    }
    try {
      if (project) await updateProject(project.id, payload)
      else await createProject({ ...payload, status: 'active', created_by: user.uid })
      await onCreated?.()
      onClose()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={isEditing ? 'Make a project update.' : 'Start something worth finishing.'} eyebrow={isEditing ? 'EDIT PROJECT' : 'NEW PROJECT'} onClose={onClose}>
      <form className="form-stack modal-form" onSubmit={handleSubmit}>
        <label>Project name<input autoFocus value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="e.g. Autumn campaign" maxLength={120} required /></label>
        <label>What is this project about? <span className="optional">Optional</span><textarea value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Give the team a little context" rows={3} maxLength={1000} /></label>
        <div className="form-grid"><label>Starts<input type="date" value={form.start_date} onChange={(e) => update('start_date', e.target.value)} /></label><label>Target date<input type="date" value={form.due_date} onChange={(e) => update('due_date', e.target.value)} /></label></div>
        <fieldset className="color-picker"><legend>Choose a project color</legend><div>{PROJECT_COLORS.map((color) => <button key={color} type="button" aria-label={`Choose ${color}`} aria-pressed={form.color === color} style={{ '--swatch': color }} onClick={() => update('color', color)} />)}</div></fieldset>
        {error && <div className="form-message error-message">{error}</div>}
        <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : isEditing ? 'Save project' : 'Create project'}</button></div>
      </form>
    </Modal>
  )
}
