import { useEffect, useState } from 'react'
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { CheckCircle2, CircleUserRound, KeyRound, Save } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { auth, updateProfile as updateProfileDocument } from '../lib/firebase.js'
import { getInitials } from '../lib/workflow.js'

export default function ProfilePage() {
  const { user, profile } = useAuth()
  const [name, setName] = useState(profile?.full_name || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => setName(profile?.full_name || ''), [profile?.full_name])

  const saveName = async (event) => {
    event.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) return setError('Enter your name before saving.')
    setBusy('name')
    setNotice('')
    setError('')
    try {
      await updateProfileDocument(user.uid, { full_name: cleanName })
      setNotice('Your profile name was updated.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy('')
    }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    setNotice('')
    setError('')
    if (newPassword.length < 8) return setError('Use at least 8 characters for the new password.')
    if (newPassword !== confirmPassword) return setError('The new passwords do not match.')
    setBusy('password')
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword)
      await reauthenticateWithCredential(auth.currentUser, credential)
      await updatePassword(auth.currentUser, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Your password was changed.')
    } catch (passwordError) {
      const messages = {
        'auth/invalid-credential': 'Your current password is incorrect.',
        'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
        'auth/weak-password': 'Choose a stronger password.',
      }
      setError(messages[passwordError.code] || passwordError.message)
    } finally {
      setBusy('')
    }
  }

  return <>
    <section className="page-intro"><div><span className="eyebrow"><span className="live-dot" /> YOUR ACCOUNT</span><h1>My profile<span className="hello-comma">.</span></h1><p>Keep your account details up to date.</p></div></section>
    {notice && <div className="form-message success-message profile-notice"><CheckCircle2 size={15} />{notice}</div>}
    {error && <div className="form-message error-message profile-notice">{error}</div>}
    <div className="profile-settings-grid">
      <section className="panel profile-settings-card">
        <div className="profile-settings-heading"><span className="avatar avatar-teal profile-large-avatar">{getInitials(name || profile?.full_name)}</span><div><h2>{profile?.full_name || 'Teammate'}</h2><p>{user.email}</p></div></div>
        <form className="form-stack" onSubmit={saveName}>
          <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>
          <label>Email address<input value={user.email || ''} disabled readOnly /></label>
          <button className="button button-primary" type="submit" disabled={busy !== '' || name.trim() === profile?.full_name}><Save size={15} />{busy === 'name' ? 'Saving…' : 'Save profile'}</button>
        </form>
        <div className="profile-photo-note"><CircleUserRound size={16} /><span>Profile photos need Firebase Cloud Storage, which requires the Blaze plan. Your initials are shown for now.</span></div>
      </section>
      <section className="panel profile-settings-card">
        <div className="profile-section-title"><span><KeyRound size={17} /></span><div><h2>Change password</h2><p>Confirm your current password first.</p></div></div>
        <form className="form-stack" onSubmit={changePassword}>
          <label>Current password<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
          <label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required /></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required /></label>
          <button className="button button-primary" type="submit" disabled={busy !== ''}>{busy === 'password' ? 'Updating…' : 'Update password'}</button>
        </form>
      </section>
    </div>
  </>
}
