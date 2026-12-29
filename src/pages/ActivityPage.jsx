import { useEffect, useMemo, useState } from 'react'
import { Activity, CalendarClock } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeActivity, subscribeMembers } from '../lib/firebase.js'
import { getInitials } from '../lib/workflow.js'

const actionLabels = {
  project_created: 'created a project',
  project_updated: 'updated a project',
  project_deleted: 'deleted a project',
  task_created: 'created a task',
  task_updated: 'updated a task',
  task_deleted: 'deleted a task',
  comment_added: 'commented on a task',
  member_approved: 'approved a teammate',
  member_role_updated: 'changed a team role',
  profile_updated: 'updated a profile',
}

export default function ActivityPage() {
  const { user, profile } = useAuth()
  const [activities, setActivities] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const memberById = useMemo(() => Object.fromEntries(members.map((member) => [member.id, member])), [members])

  useEffect(() => {
    const stopActivity = subscribeActivity((items) => {
      setActivities(items)
      setLoading(false)
      setError('')
    }, (subscribeError) => {
      setError(subscribeError.message)
      setLoading(false)
    })
    const stopMembers = subscribeMembers(profile?.role === 'admin', setMembers, (membersError) => setError(membersError.message))
    return () => { stopActivity(); stopMembers() }
  }, [profile?.role])

  return <>
    <section className="page-intro"><div><span className="eyebrow"><span className="live-dot" /> THE TEAM’S RECENT WORK</span><h1>Activity<span className="hello-comma">.</span></h1><p>A shared timeline of project and task updates.</p></div><div className="team-count-card"><Activity size={17} /><span><strong>{activities.length}</strong> recent updates</span></div></section>
    {error && <div className="inline-alert">{error}</div>}
    <section className="panel activity-panel">
      {loading ? <div className="loading-card"><span className="spinner" />Gathering recent activity…</div> : activities.length ? <div className="activity-list">{activities.map((item) => {
        const actor = memberById[item.actor_id]
        const actorName = actor?.full_name || (item.actor_id === user.uid ? profile?.full_name : 'A teammate')
        const date = item.created_at?.toDate ? item.created_at.toDate() : new Date(item.created_at)
        return <article className="activity-row" key={item.id}>
          <span className="avatar avatar-mini">{getInitials(actorName || 'Teammate')}</span>
          <div className="activity-copy"><p><strong>{actorName}</strong> {actionLabels[item.action] || 'made an update'}{item.title ? <>: <b>{item.title}</b></> : null}</p>{item.detail && <small>{item.detail}</small>}</div>
          <time><CalendarClock size={13} />{Number.isNaN(date.getTime()) ? 'Just now' : date.toLocaleString()}</time>
        </article>
      })}</div> : <div className="team-empty activity-empty"><div className="empty-illustration"><Activity size={20} /></div><div><h3>No activity yet.</h3><p>Project, task, and comment updates will appear here.</p></div></div>}
    </section>
  </>
}
