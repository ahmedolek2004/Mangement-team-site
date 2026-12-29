import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, BellRing, CalendarDays, Check, CirclePlus, Clock3, FolderKanban, Plus, Sparkles, Target, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useWorkspaceData } from '../hooks/useWorkspaceData.js'
import { formatDate, getInitials, isOverdue, TASK_STATUSES } from '../lib/workflow.js'
import TaskComposer from '../components/TaskComposer.jsx'
import ProjectComposer from '../components/ProjectComposer.jsx'

export default function DashboardPage() {
  const { user, profile } = useAuth()
  const { tasks, projects, members, loading, error, refresh } = useWorkspaceData()
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [reminderPermission, setReminderPermission] = useState(() => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const completed = tasks.filter((task) => task.status === 'done').length
  const active = tasks.filter((task) => task.status !== 'done').length
  const overdue = tasks.filter((task) => isOverdue(task.due_date, task.status)).length
  const completionRate = tasks.length ? Math.round(completed / tasks.length * 100) : 0
  const currentHour = new Date().getHours()
  const greeting = currentHour < 12 ? 'Good morning' : currentHour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = profile?.full_name?.split(' ')[0] || 'there'
  const memberById = useMemo(() => Object.fromEntries(members.map((member) => [member.id, member])), [members])
  const nextTasks = [...tasks].filter((task) => task.status !== 'done').sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999')).slice(0, 5)
  const stageCounts = TASK_STATUSES.map((status) => ({ ...status, count: tasks.filter((task) => task.status === status.id).length }))

  useEffect(() => {
    if (reminderPermission !== 'granted' || !user?.uid) return
    const now = Date.now()
    tasks.filter((task) => task.due_date && task.status !== 'done').forEach((task) => {
      const dueAt = new Date(`${task.due_date}T23:59:59`).getTime()
      const hoursLeft = (dueAt - now) / 3_600_000
      if (hoursLeft < 0 || hoursLeft > 24) return
      const storageKey = `plan-b-reminder:${user.uid}:${task.id}:${task.due_date}`
      try {
        if (localStorage.getItem(storageKey)) return
        localStorage.setItem(storageKey, 'shown')
        const body = `“${task.title}” is due ${hoursLeft < 1 ? 'within the hour' : 'within 24 hours'}.`
        const displayReminder = async () => {
          const registration = await navigator.serviceWorker?.ready
          if (registration?.showNotification) {
            await registration.showNotification('Plan B task due soon', { body, tag: storageKey })
          } else if (typeof Notification !== 'undefined') {
            new Notification('Plan B task due soon', { body, tag: storageKey })
          }
        }
        displayReminder().catch((error) => console.warn('Could not show a browser reminder:', error))
      } catch (reminderError) {
        console.warn('Could not display a task reminder:', reminderError)
      }
    })
  }, [tasks, reminderPermission, user?.uid])

  const enableReminders = async () => {
    if (typeof Notification === 'undefined') {
      setReminderPermission('unsupported')
      return
    }
    setReminderPermission(await Notification.requestPermission())
  }

  return (
    <>
      <section className="page-intro dashboard-intro"><div><span className="eyebrow"><span className="live-dot" /> YOUR TEAM, IN RHYTHM</span><h1>{greeting}, {firstName}<span className="hello-comma">.</span></h1><p>Here’s the shape of work today. Pick a next step and keep things moving.</p></div><div className="intro-actions">{profile?.role === 'admin' && <button className="button button-quiet" onClick={() => setNewProjectOpen(true)}><FolderKanban size={16} /> New project</button>}{reminderPermission !== 'unsupported' && <button className="button button-quiet" onClick={enableReminders} disabled={reminderPermission === 'granted' || reminderPermission === 'denied'} title="Reminders appear while the app is open and this browser allows notifications."><BellRing size={15} />{reminderPermission === 'granted' ? 'Reminders on' : reminderPermission === 'denied' ? 'Reminders blocked' : 'Enable reminders'}</button>}<button className="button button-primary" onClick={() => setNewTaskOpen(true)}><Plus size={17} /> New task</button></div></section>
      {error && <div className="inline-alert">We couldn’t load workspace data: {error}</div>}
      {loading ? <div className="loading-card"><span className="spinner" />Getting your workspace ready…</div> : <>
        <section className="stat-grid">
          <article className="stat-card stat-card-dark"><div className="stat-top"><span>Tasks in motion</span><span className="stat-icon"><ActivityIcon /></span></div><div className="stat-number">{active}<small> open</small></div><div className="stat-foot"><span className="stat-indicator"><ArrowUpRight size={14} /> Across {projects.length} projects</span><span>THIS WEEK</span></div></article>
          <article className="stat-card"><div className="stat-top"><span>Completed</span><span className="stat-icon stat-icon-green"><Check size={18} /></span></div><div className="stat-number">{completed}<small> tasks</small></div><div className="stat-foot"><span>{completionRate}% of all tasks</span><span className="stat-mini-track"><i style={{ width: `${completionRate}%` }} /></span></div></article>
          <article className="stat-card"><div className="stat-top"><span>Coming up</span><span className="stat-icon stat-icon-blue"><CalendarDays size={18} /></span></div><div className="stat-number">{tasks.filter((task) => task.due_date && task.status !== 'done' && task.due_date >= new Date().toISOString().slice(0, 10)).length}<small> due soon</small></div><div className="stat-foot"><span>Deadlines on the horizon</span><span className="stat-icon-small"><ArrowDownRight size={14} /></span></div></article>
          <article className={`stat-card ${overdue ? 'stat-card-alert' : ''}`}><div className="stat-top"><span>Needs a look</span><span className="stat-icon stat-icon-amber"><Clock3 size={18} /></span></div><div className="stat-number">{overdue}<small> overdue</small></div><div className="stat-foot"><span>{overdue ? 'A quick check-in could help' : 'You’re right on track'}</span><Target size={15} /></div></article>
        </section>

        <section className="dashboard-grid">
          <article className="panel flow-panel"><div className="panel-heading"><div><span className="eyebrow">THE WORK, AT A GLANCE</span><h2>Project pulse</h2></div><Link className="quiet-link" to="/app/tasks">Open task board <ArrowRight size={15} /></Link></div>
            {tasks.length ? <div className="flow-content"><div className="flow-summary"><div className="flow-total">{tasks.length}<span>total tasks</span></div><div className="flow-legend"><span><i className="legend-dot legend-done" />{completed} done</span><span><i className="legend-dot legend-open" />{active} open</span></div></div><div className="flow-bar">{stageCounts.filter((stage) => stage.count).map((stage) => <span key={stage.id} className={`flow-segment flow-${stage.id}`} style={{ width: `${Math.max(stage.count / tasks.length * 100, 5)}%` }} title={`${stage.label}: ${stage.count}`} />)}</div><div className="stage-list">{stageCounts.map((stage) => <div key={stage.id} className="stage-row"><span className={`stage-mark stage-${stage.id}`} /><span>{stage.label}</span><strong>{stage.count}</strong></div>)}</div></div> : <div className="empty-state compact-empty"><div className="empty-illustration"><Sparkles size={20} /></div><h3>Your first chapter is waiting.</h3><p>Create a task and give the team a clear place to start.</p><button className="button button-primary button-small" onClick={() => setNewTaskOpen(true)}><Plus size={15} /> Add your first task</button></div>}
          </article>

          <article className="panel upcoming-panel"><div className="panel-heading"><div><span className="eyebrow">THE NEXT FEW STEPS</span><h2>Up next</h2></div><Link to="/app/tasks" className="icon-button" aria-label="See all tasks"><ArrowRight size={17} /></Link></div>
            {nextTasks.length ? <div className="upcoming-list">{nextTasks.map((task) => { const stage = TASK_STATUSES.find((item) => item.id === task.status); const assignee = memberById[task.assigned_to]; return <div className="upcoming-row" key={task.id}><span className={`task-check status-check-${task.status}`}>{task.status === 'done' && <Check size={13} />}</span><div className="upcoming-copy"><strong>{task.title}</strong><span>{task.due_date ? `Due ${formatDate(task.due_date)}` : stage?.label}</span></div><span className="avatar avatar-mini" title={assignee?.full_name || 'Unassigned'}>{assignee ? getInitials(assignee.full_name) : '—'}</span></div>})}</div> : <div className="empty-state compact-empty"><p>No tasks on the board yet.</p><button className="text-link" onClick={() => setNewTaskOpen(true)}>Create one now <ArrowRight size={14} /></button></div>}
            <Link className="panel-footer-link" to="/app/tasks">See all tasks <ArrowRight size={14} /></Link>
          </article>
        </section>

        <section className="section-block"><div className="section-heading"><div><span className="eyebrow">WHAT WE’RE MAKING</span><h2>Projects <span className="count-pill">{projects.length}</span></h2></div><div className="section-actions"><Link className="quiet-link" to="/app/projects">All projects <ArrowRight size={15} /></Link>{profile?.role === 'admin' && <button className="icon-button add-project-icon" onClick={() => setNewProjectOpen(true)} aria-label="Create project"><CirclePlus size={19} /></button>}</div></div>
          {projects.length ? <div className="project-grid">{projects.slice(0, 3).map((project) => { const projectTasks = tasks.filter((task) => task.project_id === project.id); const done = projectTasks.filter((task) => task.status === 'done').length; const percent = projectTasks.length ? Math.round(done / projectTasks.length * 100) : 0; return <Link to="/app/projects" className="project-card" key={project.id} style={{ '--project-color': project.color }}><div className="project-card-top"><span className="project-color-dot" /><span className="project-status"><i /> {project.status}</span></div><h3>{project.name}</h3><p>{project.description || 'A shared space for the next good thing.'}</p><div className="project-progress-meta"><span>{done} of {projectTasks.length} tasks</span><strong>{percent}%</strong></div><div className="progress-track project-track"><span style={{ width: `${percent}%` }} /></div><div className="project-card-bottom"><span><CalendarDays size={14} /> {project.due_date ? formatDate(project.due_date) : 'No deadline'}</span><span className="avatar avatar-mini">{getInitials(profile?.full_name)}</span></div></Link>})}</div> : <div className="panel empty-project-panel"><div className="empty-illustration"><FolderKanban size={20} /></div><div><h3>A space for the bigger picture.</h3><p>Group related tasks into a project and make progress easier to see.</p></div>{profile?.role === 'admin' && <button className="button button-quiet button-small" onClick={() => setNewProjectOpen(true)}><Plus size={15} /> Create a project</button>}</div>}
        </section>

        <footer className="page-footer"><span>Made for good work, by Plan B Team.</span><span><UsersRound size={14} /> {members.filter((member) => member.approval_status === 'approved').length} teammates building together</span></footer>
      </>}
      {newTaskOpen && <TaskComposer onClose={() => setNewTaskOpen(false)} onCreated={refresh} projects={projects} members={members} />}
      {newProjectOpen && profile?.role === 'admin' && <ProjectComposer onClose={() => setNewProjectOpen(false)} onCreated={refresh} />}
    </>
  )
}

function ActivityIcon() { return <Sparkles size={17} /> }
