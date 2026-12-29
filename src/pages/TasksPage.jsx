import { useEffect, useMemo, useState } from 'react'
import { AlignLeft, ArrowDown, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, CirclePlus, Clock3, LayoutGrid, List, MessageCircle, MoreHorizontal, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useWorkspaceData } from '../hooks/useWorkspaceData.js'
import { formatDate, getInitials, isOverdue, PRIORITIES, TASK_STATUSES } from '../lib/workflow.js'
import { addComment, notifyTaskPerson, removeTask, subscribeComments, updateTask } from '../lib/firebase.js'
import TaskComposer from '../components/TaskComposer.jsx'
import Modal from '../components/Modal.jsx'

export default function TasksPage() {
  const { user, profile } = useAuth()
  const { tasks, projects, members, loading, error, refresh } = useWorkspaceData()
  const [view, setView] = useState('board')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [detailTask, setDetailTask] = useState(null)
  const [notice, setNotice] = useState('')
  const memberById = useMemo(() => Object.fromEntries(members.map((member) => [member.id, member])), [members])
  const projectById = useMemo(() => Object.fromEntries(projects.map((project) => [project.id, project])), [projects])
  const filtered = tasks.filter((task) => {
    const textMatch = `${task.title} ${task.description}`.toLowerCase().includes(search.toLowerCase())
    return textMatch && (statusFilter === 'all' || task.status === statusFilter) && (priorityFilter === 'all' || task.priority === priorityFilter)
  })

  const moveTask = async (task, status) => {
    if (task.status === status) return
    setNotice('')
    try {
      await updateTask(task.id, { status })
      if (task.created_by !== user.uid) {
        await notifyTaskPerson(task.created_by, user.uid, task.id, `A task you created has moved to ${status.replaceAll('_', ' ')}: ${task.title}`)
      }
      await refresh()
    } catch (updateError) {
      setNotice(updateError.message)
    }
  }

  const deleteTask = async (task) => {
    if (!window.confirm(`Delete “${task.title}”? This also removes its comments.`)) return
    try {
      await removeTask(task.id)
      setNotice('Task removed.')
      await refresh()
    } catch (deleteError) {
      setNotice(deleteError.message)
    }
  }

  return (
    <>
      <section className="page-intro tasks-intro"><div><span className="eyebrow"><span className="live-dot" /> KEEP THE WORK MOVING</span><h1>The task board<span className="hello-comma">.</span></h1><p>Clear owners, honest progress, and room to make good work happen.</p></div><button className="button button-primary" onClick={() => setNewTaskOpen(true)}><Plus size={17} /> New task</button></section>
      <section className="panel tasks-panel">
        <div className="task-toolbar"><div className="view-toggle"><button className={view === 'board' ? 'view-active' : ''} onClick={() => setView('board')}><LayoutGrid size={16} /> Board</button><button className={view === 'list' ? 'view-active' : ''} onClick={() => setView('list')}><List size={17} /> List</button><button className={view === 'calendar' ? 'view-active' : ''} onClick={() => setView('calendar')}><CalendarDays size={16} /> Calendar</button></div><div className="task-filters"><label className="search-field"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a task…" /></label><label className="select-filter"><SlidersHorizontal size={15} /><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="all">Every stage</option>{TASK_STATUSES.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}</select></label><label className="select-filter priority-filter"><select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}><option value="all">All priorities</option>{PRIORITIES.map((priority) => <option key={priority.id} value={priority.id}>{priority.label}</option>)}</select><ArrowDown size={13} /></label></div></div>
        {notice && <div className="inline-alert">{notice}</div>}{error && <div className="inline-alert">{error}</div>}
        {loading ? <div className="loading-card"><span className="spinner" />Loading the board…</div> : view === 'board' ? <div className="kanban-scroll"><div className="kanban-board">{TASK_STATUSES.map((status) => { const columnTasks = filtered.filter((task) => task.status === status.id); return <section className="kanban-column" key={status.id} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const taskId = e.dataTransfer.getData('text/task-id'); const task = tasks.find((item) => item.id === taskId); if (task) moveTask(task, status.id) }}><div className="kanban-heading"><span className={`column-indicator indicator-${status.id}`} /><h2>{status.label}</h2><span className="column-count">{columnTasks.length}</span><button className="icon-button column-add" aria-label={`Add task to ${status.label}`} onClick={() => setNewTaskOpen(true)}><Plus size={16} /></button></div><div className="kanban-cards">{columnTasks.map((task) => <TaskCard key={task.id} task={task} member={memberById[task.assigned_to]} project={projectById[task.project_id]} canEdit={profile?.role === 'admin' || task.created_by === user.uid} onEdit={() => setEditingTask(task)} onDetails={() => setDetailTask(task)} onMove={moveTask} onDelete={() => deleteTask(task)} />)}{!columnTasks.length && <div className="column-empty">A little breathing room.</div>}</div></section>})}</div></div> : view === 'list' ? <TaskTable tasks={filtered} memberById={memberById} projectById={projectById} onDetails={setDetailTask} onEdit={(task) => setEditingTask(task)} userId={user.uid} isAdmin={profile?.role === 'admin'} onMove={moveTask} /> : <TaskCalendar tasks={filtered} onDetails={setDetailTask} />}
        {!loading && filtered.length === 0 && <div className="empty-state task-empty"><div className="empty-illustration"><AlignLeft size={20} /></div><h3>No tasks found.</h3><p>{tasks.length ? 'Try clearing a filter or changing your search.' : 'Create the first task and give the team a clear next step.'}</p>{!tasks.length && <button className="button button-primary button-small" onClick={() => setNewTaskOpen(true)}><Plus size={15} /> Create a task</button>}</div>}
      </section>
      <div className="tasks-footnote"><span><span className="footnote-pip" /> Updates are shared with your approved team in real time.</span><span>{filtered.length} of {tasks.length} tasks</span></div>
      {newTaskOpen && <TaskComposer onClose={() => setNewTaskOpen(false)} onCreated={refresh} projects={projects} members={members} />}
      {editingTask && <TaskComposer task={editingTask} onClose={() => setEditingTask(null)} onCreated={refresh} projects={projects} members={members} />}
      {detailTask && <TaskDetail task={detailTask} members={members} onClose={() => setDetailTask(null)} />}
    </>
  )
}

function TaskCard({ task, member, project, canEdit, onEdit, onDetails, onMove, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const currentIndex = TASK_STATUSES.findIndex((item) => item.id === task.status)
  const nextStatus = TASK_STATUSES[currentIndex + 1]
  return <article className="task-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/task-id', task.id)}>
    <div className="task-card-top"><span className={`priority-label priority-${task.priority}`}><i />{task.priority}</span><div className="task-menu-wrap"><button className="icon-button task-more" aria-label="Task actions" onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={18} /></button>{menuOpen && <><button aria-label="Close task menu" className="menu-dismiss" onClick={() => setMenuOpen(false)} /><div className="task-menu">{canEdit && <button onClick={() => { onEdit(); setMenuOpen(false) }}>Edit task</button>}{nextStatus && <button onClick={() => { onMove(task, nextStatus.id); setMenuOpen(false) }}>Move to {nextStatus.label}</button>}<button onClick={() => { onDetails(); setMenuOpen(false) }}>View comments</button>{canEdit && <button className="menu-danger" onClick={() => { onDelete(); setMenuOpen(false) }}><Trash2 size={14} /> Delete task</button>}</div></>}</div></div>
    <button className="task-title-button" onClick={onDetails}><h3>{task.title}</h3></button><p className="task-card-description">{task.description || 'No extra details yet.'}</p>
    {project && <div className="task-project-chip"><i style={{ background: project.color }} />{project.name}</div>}
    {!!task.labels?.length && <div className="task-label-list task-card-labels">{task.labels.slice(0, 3).map((label) => <span className="task-label" key={label}>{label}</span>)}</div>}
    <div className="task-card-bottom"><div className={`task-due ${isOverdue(task.due_date, task.status) ? 'due-overdue' : ''}`}>{task.due_date ? <><CalendarDays size={14} />{formatDate(task.due_date)}</> : <><Clock3 size={14} />No due date</>}</div><div className="task-card-people"><button className="comments-mini" onClick={onDetails} aria-label="Open comments"><MessageCircle size={14} /></button><span className="avatar avatar-mini" title={member?.full_name || 'Unassigned'}>{member ? getInitials(member.full_name) : '—'}</span></div></div>
  </article>
}

function TaskTable({ tasks, memberById, projectById, onDetails, onEdit, userId, isAdmin, onMove }) {
  return <div className="table-wrap"><table className="task-table"><thead><tr><th>Task</th><th>Project</th><th>Assignee</th><th>Stage</th><th>Priority</th><th>Due date</th><th aria-label="Actions" /></tr></thead><tbody>{tasks.map((task) => { const canEdit = isAdmin || task.created_by === userId; const assignee = memberById[task.assigned_to]; const project = projectById[task.project_id]; return <tr key={task.id}><td><button className="table-task-name" onClick={() => onDetails(task)}><span className={`task-check status-check-${task.status}`}>{task.status === 'done' && <Check size={12} />}</span><span><strong>{task.title}</strong><small>{task.description || 'No description'}</small></span></button></td><td>{project ? <span className="table-project"><i style={{ background: project.color }} />{project.name}</span> : <span className="muted">—</span>}</td><td><span className="table-assignee">{assignee && <span className="avatar avatar-mini">{getInitials(assignee.full_name)}</span>}{assignee?.full_name || 'Unassigned'}</span></td><td><select aria-label={`Stage for ${task.title}`} className={`table-stage stage-select-${task.status}`} value={task.status} onChange={(e) => onMove(task, e.target.value)}>{TASK_STATUSES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></td><td><span className={`priority-label priority-${task.priority}`}><i />{task.priority}</span></td><td className={isOverdue(task.due_date, task.status) ? 'due-overdue' : ''}>{task.due_date ? formatDate(task.due_date, { month: 'short', day: 'numeric', year: '2-digit' }) : '—'}</td><td><button className="icon-button row-action" aria-label={canEdit ? 'Edit task' : 'Open comments'} onClick={() => canEdit ? onEdit(task) : onDetails(task)}><MoreHorizontal size={18} /></button></td></tr>})}</tbody></table></div>
}

function TaskCalendar({ tasks, onDetails }) {
  const [month, setMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })
  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const firstDay = new Date(year, monthIndex, 1).getDay()
  const cells = Array.from({ length: 42 }, (_, index) => new Date(year, monthIndex, index - firstDay + 1))
  const tasksByDate = tasks.reduce((grouped, task) => {
    if (task.due_date) grouped[task.due_date] = [...(grouped[task.due_date] || []), task]
    return grouped
  }, {})
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(month)
  const todayKey = localDateKey(new Date())

  return <section className="task-calendar">
    <header className="calendar-heading"><div><span className="eyebrow">DEADLINES, IN VIEW</span><h2>{monthName}</h2></div><div className="calendar-month-actions"><button className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}><ChevronLeft size={17} /></button><button className="button button-quiet button-small" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button><button className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}><ChevronRight size={17} /></button></div></header>
    <div className="calendar-grid">
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
      {cells.map((date) => {
        const key = localDateKey(date)
        const dayTasks = tasksByDate[key] || []
        const inMonth = date.getMonth() === monthIndex
        return <div key={key} className={`calendar-day ${inMonth ? '' : 'calendar-day-other'} ${key === todayKey ? 'calendar-day-today' : ''}`}>
          <span className="calendar-date">{date.getDate()}</span>
          <div className="calendar-day-tasks">{dayTasks.slice(0, 3).map((task) => <button key={task.id} className={`calendar-task calendar-task-${task.status}`} title={task.title} onClick={() => onDetails(task)}><i />{task.title}</button>)}{dayTasks.length > 3 && <span className="calendar-overflow">+{dayTasks.length - 3} more</span>}</div>
        </div>
      })}
    </div>
    {!tasks.some((task) => task.due_date) && <p className="calendar-empty-note">Tasks with due dates will appear on the calendar.</p>}
  </section>
}

function localDateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function TaskDetail({ task, members, onClose }) {
  const { user, profile } = useAuth()
  const [comments, setComments] = useState([])
  const [comment, setComment] = useState('')
  const [mentionIds, setMentionIds] = useState([])
  const [subtasks, setSubtasks] = useState(task.subtasks ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const memberById = Object.fromEntries(members.map((member) => [member.id, member]))
  const canManageTask = profile?.role === 'admin' || task.created_by === user.uid

  const toggleSubtask = async (subtaskId) => {
    if (!canManageTask) return
    const previous = subtasks
    const updated = subtasks.map((item) => item.id === subtaskId ? { ...item, done: !item.done } : item)
    setSubtasks(updated)
    try {
      await updateTask(task.id, { subtasks: updated })
    } catch (updateError) {
      setSubtasks(previous)
      setError(updateError.message)
    }
  }

  useEffect(() => {
    setLoading(true)
    return subscribeComments(task.id, (nextComments) => {
      setComments(nextComments)
      setLoading(false)
      setError('')
    }, (loadError) => {
      setError(loadError.message)
      setLoading(false)
    })
  }, [task.id])

  const sendComment = async (event) => {
    event.preventDefault()
    if (!comment.trim()) return
    setBusy(true)
    setError('')
    try {
      const mentionTargets = [...new Set(mentionIds)].filter((id) => id !== user.uid)
      const commentId = await addComment({ task_id: task.id, author_id: user.uid, body: comment.trim(), mention_ids: mentionTargets })
      await notifyTaskPerson(task.created_by, user.uid, task.id, `New comment on your task: ${task.title}`)
      if (task.assigned_to && task.assigned_to !== task.created_by) {
        await notifyTaskPerson(task.assigned_to, user.uid, task.id, `New comment on an assigned task: ${task.title}`)
      }
      await Promise.all(mentionTargets.map((memberId) => notifyTaskPerson(memberId, user.uid, task.id, `You were mentioned in a comment on: ${task.title}`, { comment_id: commentId })))
      setComment('')
      setMentionIds([])
    } catch (insertError) {
      setError(insertError.message)
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={task.title} eyebrow="TASK CONVERSATION" onClose={onClose} size="wide">
    <div className="task-detail-content">
      <div className="task-detail-summary">
        <span className={`priority-label priority-${task.priority}`}><i />{task.priority} priority</span>
        {task.description && <p>{task.description}</p>}
        {!!task.labels?.length && <div className="task-label-list">{task.labels.map((label) => <span className="task-label" key={label}>{label}</span>)}</div>}
        <span className="detail-due">{task.due_date ? `Due ${formatDate(task.due_date, { month: 'long', day: 'numeric', year: 'numeric' })}` : 'No due date'}</span>
      </div>
      {!!subtasks.length && <section className="subtask-list"><h3>Checklist <span>{subtasks.filter((item) => item.done).length}/{subtasks.length}</span></h3>{subtasks.map((item) => <label className={`subtask-item ${item.done ? 'subtask-done' : ''}`} key={item.id}><input type="checkbox" checked={Boolean(item.done)} disabled={!canManageTask} onChange={() => toggleSubtask(item.id)} /><span>{item.title}</span></label>)}{!canManageTask && <small>Only the task creator or an admin can edit this checklist.</small>}</section>}
      <div className="comments-section">
        <h3>Conversation <span>{comments.length}</span></h3>
        {loading ? <p className="muted">Loading comments…</p> : comments.length ? <div className="comment-list">{comments.map((item) => {
          const authorName = memberById[item.author_id]?.full_name || (item.author_id === user.uid ? profile?.full_name : 'Teammate')
          const mentions = (item.mention_ids ?? []).map((id) => memberById[id]?.full_name).filter(Boolean)
          return <article className="comment-row" key={item.id}><span className="avatar avatar-mini">{getInitials(authorName || 'Teammate')}</span><div><div className="comment-meta"><strong>{authorName || 'Teammate'}</strong><span>{new Date(item.created_at).toLocaleString()}</span></div><p>{item.body}</p>{mentions.length > 0 && <small className="comment-mentions">Mentioned: {mentions.map((name) => `@${name}`).join(', ')}</small>}</div></article>
        })}</div> : <div className="no-comments"><MessageCircle size={19} /><span>No messages yet. Start the conversation.</span></div>}
        {error && <div className="form-message error-message">{error}</div>}
        <form className="comment-form comment-form-mentions" onSubmit={sendComment}>
          <label className="mention-picker">Mention teammates <span className="optional">Optional · Ctrl/Cmd-click to select more than one</span><select multiple size={Math.min(4, Math.max(2, members.filter((member) => member.approval_status === 'approved' && member.id !== user.uid).length))} value={mentionIds} onChange={(event) => setMentionIds([...event.target.selectedOptions].map((option) => option.value))}>{members.filter((member) => member.approval_status === 'approved' && member.id !== user.uid).map((member) => <option key={member.id} value={member.id}>{member.full_name}</option>)}</select></label>
          <div className="comment-compose-row"><textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share an update or ask a question…" rows={2} maxLength={3000} /><button className="button button-primary button-small" disabled={busy || !comment.trim()}>{busy ? 'Sending…' : 'Send update'}</button></div>
        </form>
      </div>
    </div>
  </Modal>
}
