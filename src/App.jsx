import { Navigate, Route, Routes } from 'react-router-dom'
import { Check, CircleHelp, LockKeyhole, Sparkles } from 'lucide-react'
import { hasFirebaseConfig } from './lib/firebase.js'
import { useAuth } from './context/AuthContext.jsx'
import AppShell from './components/AppShell.jsx'
import AuthPages, { LandingPage } from './pages/AuthPages.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import TasksPage from './pages/TasksPage.jsx'
import ProjectsPage from './pages/ProjectsPage.jsx'
import TeamPage from './pages/TeamPage.jsx'
import ChatPage from './pages/ChatPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import ActivityPage from './pages/ActivityPage.jsx'

function SetupRequired() {
  return (
    <main className="setup-screen">
      <div className="setup-card">
        <div className="brand-mark"><Sparkles size={20} /></div>
        <span className="eyebrow">ONE LAST CONNECTION</span>
        <h1>Connect your workspace.</h1>
        <p className="muted">The React app is ready. Add your Firebase web app settings to a local <code>.env</code> file to connect sign-in and workspace data.</p>
        <pre>VITE_FIREBASE_API_KEY=your-web-api-key<br />VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com<br />VITE_FIREBASE_PROJECT_ID=your-project-id<br />VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app<br />VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id<br />VITE_FIREBASE_APP_ID=your-app-id</pre>
        <div className="setup-note"><LockKeyhole size={17} /><span>These are public Firebase web-app settings, not server secrets. Secure data access with Firestore Rules.</span></div>
        <div className="setup-note"><CircleHelp size={17} /><span>Deploy <code>firestore.rules</code> and enable Email/Password in Firebase Authentication before signing in.</span></div>
        <div className="setup-note"><Check size={17} /><span>Create your first account, then promote its profile document to admin in Firestore as described in README.</span></div>
      </div>
    </main>
  )
}

function ProtectedApp() {
  const { user, profile, loading, profileError } = useAuth()
  if (loading) return <div className="loading-screen"><span className="spinner" />Loading your workspace</div>
  if (!user) return <Navigate to="/login" replace />
  if (profileError) return <main className="center-state"><h1>We couldn’t load your profile.</h1><p>{profileError}</p><p>Check that the Firestore database exists and the deployed security rules allow this profile read.</p></main>
  if (!profile) return <main className="center-state"><span className="spinner" /><h1>Setting up your profile…</h1></main>
  if (profile.approval_status !== 'approved') return <AuthPages.Pending profile={profile} />

  return (
    <AppShell>
      <Routes>
        <Route index element={<DashboardPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="team" element={profile.role === 'admin' ? <TeamPage /> : <Navigate to="/app" replace />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </AppShell>
  )
}

export default function App() {
  if (!hasFirebaseConfig) return <SetupRequired />
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPages mode="login" />} />
      <Route path="/request-access" element={<AuthPages mode="request" />} />
      <Route path="/app/*" element={<ProtectedApp />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
