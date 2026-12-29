import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './styles.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Could not register the offline app shell:', error))
  })
}

class AppErrorBoundary extends React.Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Application render failed:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <main className="center-state">
          <h1>The workspace hit an unexpected error.</h1>
          <p>{this.state.error.message || 'Refresh the page and try again.'}</p>
          <button className="button button-primary" onClick={() => window.location.reload()}>Reload workspace</button>
        </main>
      )
    }
    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AppErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)
