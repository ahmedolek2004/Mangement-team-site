import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, CircleHelp, LockKeyhole, Sparkles } from 'lucide-react'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, createProfile } from '../lib/firebase.js'
import { useAuth } from '../context/AuthContext.jsx'

export function LandingPage() {
  const { user, profile, loading } = useAuth()
  if (!loading && user && profile) return <Navigate to="/app" replace />
  return (
    <main className="landing-page">
      <nav className="landing-nav wrap">
        <Link className="brand" to="/"><span className="brand-mark"><Sparkles size={18} /></span><span>plan b<span className="brand-dot">.</span></span></Link>
        <div className="landing-nav-actions"><Link to="/login" className="text-link">Sign in</Link><Link to="/request-access" className="button button-dark button-small">Join the team <ArrowRight size={15} /></Link></div>
      </nav>
      <section className="hero wrap">
        <div className="hero-copy">
          <span className="eyebrow"><span className="live-dot" /> TEAMWORK, WITH A CLEAR NEXT STEP</span>
          <h1>Good work moves<br />when everyone<br /><em>moves together.</em></h1>
          <p>One calm place to see what matters, who owns it, and what happens next. Built for the people behind Plan B Team.</p>
          <div className="hero-actions"><Link className="button button-primary" to="/request-access">Request to join <ArrowRight size={17} /></Link><Link className="button button-quiet" to="/login">I’m already a member</Link></div>
          <div className="hero-footnote"><LockKeyhole size={14} /> Private workspace · Access approved by an admin</div>
        </div>
        <div className="hero-art" aria-label="A preview of the team task board">
          <div className="art-glow" />
          <div className="mini-window">
            <div className="mini-top"><span className="mini-dot red" /><span className="mini-dot yellow" /><span className="mini-dot green" /><span className="mini-top-label">This week</span><span className="mini-top-date">TEAM VIEW</span></div>
            <div className="mini-heading"><div><span className="eyebrow">MONDAY, OCTOBER 14</span><h3>A good week starts here.</h3></div><span className="mini-avatar">PB</span></div>
            <div className="mini-progress"><div className="mini-progress-label"><span>Team momentum</span><strong>68%</strong></div><div className="progress-track"><span style={{ width: '68%' }} /></div></div>
            <div className="mini-task-list">
              <div className="mini-task"><span className="check-ring done"><CheckCircle2 size={15} /></span><span>Map the onboarding journey</span><span className="mini-tag tag-green">DONE</span></div>
              <div className="mini-task"><span className="check-ring active" /><span>Share the new campaign brief</span><span className="mini-tag tag-blue">TODAY</span></div>
              <div className="mini-task"><span className="check-ring" /><span>Review sprint priorities</span><span className="mini-tag tag-grey">THU</span></div>
            </div>
            <div className="mini-bottom"><span className="avatar-stack"><i>AM</i><i>JL</i><i>RK</i><b>+4</b></span><span>7 teammates, one shared plan</span></div>
          </div>
          <div className="floating-note"><span className="note-icon"><CheckCircle2 size={17} /></span><span><strong>Small steps add up</strong><small>4 tasks moved forward today</small></span></div>
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
        </div>
      </section>
      <section className="landing-bottom wrap"><span>LESS CHASING. MORE MAKING.</span><div><i /> Clear ownership <i /> Useful updates <i /> Work that moves</div></section>
    </main>
  )
}

export default function AuthPages({ mode = 'login' }) {
  const isRequest = mode === 'request'
  const { user, profile, loading } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  if (!loading && user && profile) return <Navigate to="/app" replace />

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      if (isRequest) {
        const credential = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password)
        await createProfile(credential.user, { fullName: form.fullName.trim(), joinMessage: form.message.trim() })
        await signOut(auth)
        setSuccess('Your request is saved. For the first account, promote its profile to admin in Firebase Console (README → Assign first admin), then sign in. Other accounts need approval from that admin. Email confirmation is not required.')
        setForm({ fullName: '', email: '', password: '', message: '' })
      } else {
        await signInWithEmailAndPassword(auth, form.email.trim(), form.password)
        navigate('/app')
      }
    } catch (submitError) {
      const messages = {
        'auth/invalid-credential': 'That email or password doesn’t match. Check your details and try again.',
        'auth/user-not-found': 'No account was found for this email. Request access to join the team.',
        'auth/email-already-in-use': 'An account already exists for this email. Try signing in instead.',
        'auth/weak-password': 'Choose a stronger password with at least 8 characters.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
        'auth/network-request-failed': 'Network error. Check your connection and try again.',
      }
      setError(messages[submitError.code] || submitError.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <Link className="brand auth-brand" to="/"><span className="brand-mark"><Sparkles size={18} /></span><span>plan b<span className="brand-dot">.</span></span></Link>
      <div className="auth-card">
        <span className="eyebrow">PLAN B TEAM WORKSPACE</span>
        <h1>{isRequest ? 'A good team starts with a hello.' : 'Welcome back.'}</h1>
        <p className="muted">{isRequest ? 'Tell us a little about yourself. A team admin will review your request.' : 'Sign in to pick up where your team left off.'}</p>
        <form onSubmit={handleSubmit} className="form-stack">
          {isRequest && <label>Your name<input autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="e.g. Alex Morgan" required maxLength={80} /></label>}
          <label>Work email<input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" required /></label>
          <label>Password<input type="password" autoComplete={isRequest ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" required minLength={8} /></label>
          {isRequest && <label>What will you be working on? <span className="optional">Optional</span><textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="A sentence or two for the team admin" rows={3} maxLength={500} /></label>}
          {error && <div className="form-message error-message">{error}</div>}
          {success && <div className="form-message success-message">{success}</div>}
          <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? 'One moment…' : isRequest ? 'Send join request' : 'Sign in'} <ArrowRight size={16} /></button>
        </form>
        <div className="auth-switch">{isRequest ? <>Already part of the team? <Link to="/login">Sign in</Link></> : <>New to Plan B Team? <Link to="/request-access">Request access</Link></>}</div>
        <div className="auth-security"><LockKeyhole size={14} /> Your workspace is private and admin-approved.</div>
      </div>
      <div className="auth-help"><CircleHelp size={14} /> Need help? Contact your team administrator.</div>
    </main>
  )
}

AuthPages.Pending = function Pending({ profile }) {
  const { signOut, refreshProfile, profileError } = useAuth()
  const [busy, setBusy] = useState(false)
  const handleRefresh = async () => {
    setBusy(true)
    await refreshProfile()
    setBusy(false)
  }
  const handleSignOut = async () => {
    setBusy(true)
    await signOut()
  }
  const rejected = profile.approval_status === 'rejected'
  const approvalNeedsCleanup = String(profile.approval_status ?? '').trim().toLowerCase() === 'approved' && profile.approval_status !== 'approved'
  return (
    <main className="pending-screen">
      <div className="pending-card">
        <div className={`pending-icon ${rejected ? 'is-rejected' : ''}`}>{rejected ? <CircleHelp size={26} /> : <CheckCircle2 size={26} />}</div>
        <span className="eyebrow">PLAN B TEAM</span>
        <h1>{rejected ? 'We couldn’t approve this request.' : 'You’re on the list.'}</h1>
        <p className="muted">{rejected ? 'Please contact the team administrator if you think this is a mistake.' : `Thanks${profile.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}. An admin will review your request. We’ll let you know when your workspace is ready.`}</p>
        {profile.join_message && <blockquote>“{profile.join_message}”</blockquote>}
        {approvalNeedsCleanup && <div className="form-message error-message">Firebase saved the approval value as {JSON.stringify(profile.approval_status)}. In Firestore, edit it to exactly <code>approved</code> with no spaces before or after.</div>}
        {profileError && <div className="form-message error-message">{profileError}</div>}
        <button className="button button-primary button-full" onClick={handleRefresh} disabled={busy}>{busy ? 'Checking…' : 'I’ve been approved — check again'}</button>
        <button className="button button-quiet button-full" onClick={handleSignOut} disabled={busy}>Sign out</button>
      </div>
    </main>
  )
}
