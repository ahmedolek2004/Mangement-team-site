import { useState } from 'react'
import { ArrowRight, Check, Clock3, Mail, ShieldCheck, UserCheck, UserRoundPlus, UsersRound, X } from 'lucide-react'
import { updateProfile } from '../lib/firebase.js'
import { useWorkspaceData } from '../hooks/useWorkspaceData.js'
import { getInitials, formatDate } from '../lib/workflow.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function TeamPage() {
  const { user } = useAuth()
  const { members, loading, error, refresh } = useWorkspaceData()
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const pending = members.filter((member) => member.approval_status === 'pending')
  const approved = members.filter((member) => member.approval_status === 'approved')

  const updateMember = async (member, values, message) => {
    setBusyId(member.id)
    setNotice('')
    try {
      await updateProfile(member.id, values)
      setNotice(message)
      await refresh()
    } catch (updateError) {
      setNotice(updateError.message)
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <section className="page-intro"><div><span className="eyebrow"><span className="live-dot" /> GOOD PEOPLE, GOOD WORK</span><h1>Your team<span className="hello-comma">.</span></h1><p>Make room for new voices. Keep the right people in the loop.</p></div><div className="team-count-card"><UsersRound size={18} /><span><strong>{approved.length}</strong> teammates</span></div></section>
      {error && <div className="inline-alert">{error}</div>}{notice && <div className="inline-alert">{notice}</div>}
      <section className="team-stats"><article><span className="team-stat-icon team-stat-teal"><UsersRound size={18} /></span><span><strong>{approved.length}</strong><small>Active members</small></span></article><article><span className="team-stat-icon team-stat-amber"><Clock3 size={18} /></span><span><strong>{pending.length}</strong><small>Waiting for review</small></span></article><article><span className="team-stat-icon team-stat-blue"><ShieldCheck size={18} /></span><span><strong>{approved.filter((member) => member.role === 'admin').length}</strong><small>Workspace admins</small></span></article></section>
      <section className="panel team-panel"><div className="panel-heading team-panel-heading"><div><span className="eyebrow">A SEAT AT THE TABLE</span><h2>Join requests {pending.length > 0 && <span className="count-pill count-pill-alert">{pending.length}</span>}</h2></div><span className="table-caption">Review requests before granting workspace access.</span></div>
        {loading ? <div className="loading-card"><span className="spinner" />Loading the team…</div> : pending.length ? <div className="requests-list">{pending.map((member) => <article className="request-row" key={member.id}><span className="avatar avatar-request">{getInitials(member.full_name)}</span><div className="request-main"><div className="request-name"><strong>{member.full_name}</strong><span className="pending-label"><i /> Pending</span></div><div className="request-email"><Mail size={14} />{member.email || 'Email not available'}</div>{member.join_message && <p className="request-message">“{member.join_message}”</p>}</div><span className="request-date">Joined {formatDate(member.created_at)}</span><div className="request-actions"><button className="button button-approve button-small" disabled={busyId === member.id} onClick={() => updateMember(member, { approval_status: 'approved' }, `${member.full_name} is now part of the team.`)}><Check size={15} /> Approve</button><button className="icon-button reject-button" title="Decline request" disabled={busyId === member.id} onClick={() => updateMember(member, { approval_status: 'rejected' }, `Request from ${member.full_name} declined.`)}><X size={17} /></button></div></article>)}</div> : <div className="team-empty"><div className="empty-illustration"><UserCheck size={20} /></div><div><h3>All caught up.</h3><p>New join requests will appear here for your review.</p></div></div>}
      </section>
      <section className="panel members-panel"><div className="panel-heading team-panel-heading"><div><span className="eyebrow">THE PEOPLE BEHIND THE PLAN</span><h2>Team members</h2></div><span className="table-caption">{approved.length} approved {approved.length === 1 ? 'member' : 'members'}</span></div>{loading ? <div className="loading-card"><span className="spinner" />Loading members…</div> : approved.length ? <div className="member-list">{approved.map((member) => <article className="member-row" key={member.id}><span className={`avatar ${member.role === 'admin' ? 'avatar-dark' : 'avatar-teal'}`}>{getInitials(member.full_name)}</span><span className="member-name"><strong>{member.full_name}{member.id === user.uid && <em>YOU</em>}</strong><small>{member.role === 'admin' ? 'Workspace administrator' : 'Team member'}</small></span><span className="member-joined">Joined {formatDate(member.created_at, { month: 'short', year: 'numeric' })}</span>{member.id === user.uid ? <span className="role-badge role-admin"><ShieldCheck size={14} />{member.role}</span> : <select aria-label={`Role for ${member.full_name}`} className="role-select" value={member.role} disabled={busyId === member.id} onChange={(e) => updateMember(member, { role: e.target.value }, `${member.full_name} role updated.`)}><option value="member">Member</option><option value="admin">Admin</option></select>}</article>)}</div> : <div className="team-empty"><div className="empty-illustration"><UserRoundPlus size={20} /></div><div><h3>It’s quiet in here.</h3><p>Approve a join request to welcome your first teammate.</p></div><ArrowRight size={16} /></div>}</section>
      <div className="team-security-note"><ShieldCheck size={16} /><span>Only admins can review requests and manage workspace roles.</span></div>
    </>
  )
}
