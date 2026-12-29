import { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Activity, Bell, Check, ChevronDown, CircleUserRound, FolderKanban, LayoutDashboard, LogOut, Menu, MessageCircle, Sparkles, UsersRound } from 'lucide-react'
import { markNotificationRead, markNotificationsRead, subscribeChatUnread, subscribeNotifications } from '../lib/firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { getInitials } from '../lib/workflow.js'

const pageNames = {
  '/app': 'Overview',
  '/app/tasks': 'Tasks',
  '/app/projects': 'Projects',
  '/app/chat': 'Team chat',
  '/app/profile': 'My profile',
  '/app/activity': 'Activity',
  '/app/team': 'Your team',
}

export default function AppShell({ children }) {
  const { user, userId, profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState([])
  const [chatUnread, setChatUnread] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const title = useMemo(() => pageNames[location.pathname] ?? 'Workspace', [location.pathname])
  const unreadCount = notifications.filter((item) => !item.read_at).length

  useEffect(() => {
    if (!userId) {
      setNotifications([])
      return undefined
    }
    return subscribeNotifications(userId, setNotifications, (error) => {
      console.error('Could not load notifications:', error)
      setNotifications([])
    })
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setChatUnread(false)
      return undefined
    }
    return subscribeChatUnread(userId, setChatUnread, (error) => {
      console.error('Could not load chat unread state:', error)
      setChatUnread(false)
    })
  }, [userId])

  const handleSignOut = async () => {
    setSigningOut(true)
    await signOut()
    navigate('/login')
    setSigningOut(false)
  }

  const markRead = async (item) => {
    if (!item.read_at) {
      const readAt = new Date().toISOString()
      await markNotificationRead(item.id)
      setNotifications((current) => current.map((notice) => notice.id === item.id ? { ...notice, read_at: readAt } : notice))
    }
    if (item.task_id) navigate('/app/tasks')
    setNoticeOpen(false)
  }

  const navItems = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/tasks', label: 'Tasks', icon: Check },
    { to: '/app/projects', label: 'Projects', icon: FolderKanban },
    { to: '/app/chat', label: 'Chat', icon: MessageCircle },
    { to: '/app/profile', label: 'My profile', icon: CircleUserRound },
    { to: '/app/activity', label: 'Activity', icon: Activity },
    ...(profile?.role === 'admin' ? [{ to: '/app/team', label: 'Your team', icon: UsersRound }] : []),
  ]

  return (
    <div className="app-frame">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <NavLink to="/app" className="brand sidebar-brand"><span className="brand-mark"><Sparkles size={17} /></span><span>plan b<span className="brand-dot">.</span></span></NavLink>
        <div className="workspace-switch"><span className="workspace-monogram">PB</span><span><strong>Plan B Team</strong><small>Team workspace</small></span><ChevronDown size={15} /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Your team' && profile?.role === 'admin' ? <span className="nav-admin-dot" /> : null}{label === 'Chat' && chatUnread ? <span className="chat-unread-dot" aria-label="Unread messages" /> : null}</NavLink>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><span className="tip-glyph"><Activity size={15} /></span><p><strong>Keep the momentum.</strong><br />Small updates help everyone stay in sync.</p></div>
          <button className="profile-menu" onClick={handleSignOut} disabled={signingOut}>
            <span className="avatar avatar-dark">{getInitials(profile?.full_name)}</span>
            <span className="profile-copy"><strong>{profile?.full_name || user?.email}</strong><small>{profile?.role === 'admin' ? 'Workspace admin' : 'Team member'}</small></span>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      {menuOpen && <button aria-label="Close navigation" className="mobile-backdrop" onClick={() => setMenuOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-leading"><button className="icon-button menu-trigger" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>Plan B Team</span><span className="crumb-slash">/</span><strong>{title}</strong></div></div>
          <div className="topbar-actions">
            <div className="notice-wrap">
              <button className="icon-button notice-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} onClick={() => { setNoticeOpen(!noticeOpen); setMenuOpen(false) }}><Bell size={18} />{unreadCount > 0 && <span className="notice-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
              {noticeOpen && <><button className="popover-dismiss" aria-label="Close notifications" onClick={() => setNoticeOpen(false)} /><div className="notification-popover"><div className="popover-heading"><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} unread` : 'You’re all caught up'}</span></div><button onClick={async () => { const unread = notifications.filter((n) => !n.read_at); if (unread.length) await markNotificationsRead(unread); setNotifications((items) => items.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }))) }}>Mark all read</button></div>
                {notifications.length ? notifications.map((item) => <button key={item.id} className={`notification-item ${item.read_at ? '' : 'notification-unread'}`} onClick={() => markRead(item)}><span className="notification-spark"><Sparkles size={14} /></span><span><strong>{item.message}</strong><small>{new Date(item.created_at).toLocaleString()}</small></span>{!item.read_at && <i />}</button>) : <div className="empty-notifications"><Bell size={21} /><p>Updates about assigned work and comments will show up here.</p></div>}</div></>}
            </div>
            <span className="topbar-divider" />
            <span className="avatar avatar-teal">{getInitials(profile?.full_name)}</span>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">{navItems.slice(0, 5).map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `mobile-nav-item ${isActive ? 'mobile-nav-active' : ''}`}><span className="mobile-nav-icon"><Icon size={19} />{label === 'Chat' && chatUnread ? <i className="chat-unread-dot" /> : null}</span><span>{label}</span></NavLink>)}</nav>
    </div>
  )
}
