import { useState } from 'react'
import { ArrowRight, CalendarDays, Check, CirclePlus, FolderKanban, Pencil, Plus, Sparkles, Target, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useWorkspaceData } from '../hooks/useWorkspaceData.js'
import { formatDate, TASK_STATUSES } from '../lib/workflow.js'
import ProjectComposer from '../components/ProjectComposer.jsx'
import { deleteProjectDocument, updateProject } from '../lib/firebase.js'
import { Link } from 'react-router-dom'

export default function ProjectsPage() {
  const { profile } = useAuth()
  const { projects, tasks, loading, error, refresh } = useWorkspaceData()
  const [createOpen, setCreateOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [busyProject, setBusyProject] = useState('')
  const [filter, setFilter] = useState('active')
  const [notice, setNotice] = useState('')
  const shown = projects.filter((project) => filter === 'all' || project.status === filter)

  const updateStatus = async (project, status) => {
    try {
      await updateProject(project.id, { status })
      setNotice(`${project.name} is now ${status}.`)
      await refresh()
    } catch (updateError) {
      setNotice(updateError.message)
    }
  }

  const deleteProject = async (project) => {
    if (!window.confirm(`Delete “${project.name}”? Linked tasks will remain and be unlinked from this project.`)) return
    setBusyProject(project.id)
    setNotice('')
    try {
      await deleteProjectDocument(project.id)
      setNotice(`${project.name} was deleted. Its tasks are still available.`)
      await refresh()
    } catch (deleteError) {
      setNotice(deleteError.message)
    } finally {
      setBusyProject('')
    }
  }

  return (
    <>
      <section className="page-intro"><div><span className="eyebrow"><span className="live-dot" /> BIG PICTURE, SMALL STEPS</span><h1>Projects<span className="hello-comma">.</span></h1><p>Give the work a home. Let progress take care of the rest.</p></div>{profile?.role === 'admin' && <button className="button button-primary" onClick={() => setCreateOpen(true)}><Plus size={17} /> New project</button>}</section>
      <div className="projects-toolbar"><div className="filter-pills">{[['active', 'In progress'], ['completed', 'Completed'], ['all', 'Everything']].map(([id, label]) => <button key={id} className={filter === id ? 'filter-pill filter-pill-active' : 'filter-pill'} onClick={() => setFilter(id)}>{label}<span>{id === 'all' ? projects.length : projects.filter((project) => project.status === id).length}</span></button>)}</div><span className="projects-side-note">{projects.length} {projects.length === 1 ? 'shared space' : 'shared spaces'}</span></div>
      {error && <div className="inline-alert">{error}</div>}{notice && <div className="inline-alert">{notice}</div>}
      {loading ? <div className="loading-card"><span className="spinner" />Gathering project details…</div> : shown.length ? <div className="projects-page-grid">{shown.map((project) => { const projectTasks = tasks.filter((task) => task.project_id === project.id); const complete = projectTasks.filter((task) => task.status === 'done').length; const ratio = projectTasks.length ? Math.round(complete / projectTasks.length * 100) : 0; const byStage = TASK_STATUSES.map((stage) => ({ ...stage, count: projectTasks.filter((task) => task.status === stage.id).length })); return <article className="project-detail-card" key={project.id} style={{ '--project-color': project.color }}><div className="project-detail-top"><span className="project-detail-mark"><FolderKanban size={18} /></span><span className={`project-status ${project.status === 'completed' ? 'project-completed' : ''}`}><i />{project.status}</span>{profile?.role === 'admin' && <select className="project-status-select" aria-label={`Status for ${project.name}`} value={project.status} onChange={(e) => updateStatus(project, e.target.value)}><option value="active">In progress</option><option value="completed">Completed</option><option value="archived">Archived</option></select>}</div><span className="eyebrow">PROJECT</span><h2>{project.name}</h2><p className="project-detail-description">{project.description || 'A shared space for the next good thing.'}</p><div className="project-metrics"><span><strong>{projectTasks.length}</strong> tasks</span><span><strong>{ratio}%</strong> complete</span><span><CalendarDays size={14} />{project.due_date ? formatDate(project.due_date) : 'No deadline'}</span></div><div className="progress-track project-track"><span style={{ width: `${ratio}%` }} /></div><div className="project-stage-summary">{byStage.filter((stage) => stage.count).map((stage) => <span key={stage.id}><i className={`stage-mark stage-${stage.id}`} />{stage.count} {stage.label.toLowerCase()}</span>)}{!projectTasks.length && <span>No tasks linked yet</span>}</div><div className="project-card-actions"><Link to="/app/tasks" className="quiet-link">Open task board <ArrowRight size={15} /></Link>{profile?.role === 'admin' && <div className="project-admin-actions"><button className="icon-button" aria-label={`Edit ${project.name}`} title="Edit project" onClick={() => setEditingProject(project)}><Pencil size={14} /></button><button className="icon-button project-delete-button" aria-label={`Delete ${project.name}`} title="Delete project" disabled={busyProject === project.id} onClick={() => deleteProject(project)}><Trash2 size={14} /></button></div>}<span className="project-color-dot" /></div></article>})}</div> : <div className="panel project-empty-page"><div className="empty-illustration"><Target size={21} /></div><h2>{projects.length ? 'Nothing in this view yet.' : 'Start with the thing that matters.'}</h2><p>{projects.length ? 'Try another filter to see more projects.' : 'Projects bring the team’s related tasks and milestones into one place.'}</p>{profile?.role === 'admin' && !projects.length && <button className="button button-primary" onClick={() => setCreateOpen(true)}><CirclePlus size={16} /> Create your first project</button>}</div>}
      {!loading && projects.length > 0 && <div className="projects-footnote"><Sparkles size={15} /><span>Progress is calculated from completed tasks linked to each project.</span><Check size={15} /></div>}
      {createOpen && profile?.role === 'admin' && <ProjectComposer onClose={() => setCreateOpen(false)} onCreated={refresh} />}
      {editingProject && profile?.role === 'admin' && <ProjectComposer project={editingProject} onClose={() => setEditingProject(null)} onCreated={refresh} />}
    </>
  )
}
