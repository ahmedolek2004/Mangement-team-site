import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth'
import { auth, getProfile, hasFirebaseConfig, subscribeProfile } from '../lib/firebase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(hasFirebaseConfig)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!auth) return undefined
    let unsubscribeProfile
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeProfile?.()
      setSession(user ? { user } : null)
      setProfile(null)
      setProfileError('')
      if (!user) {
        setLoading(false)
        return
      }
      setLoading(true)
      unsubscribeProfile = subscribeProfile(user.uid, (nextProfile) => {
        setProfile(nextProfile)
        setProfileError('')
        setLoading(false)
      }, (error) => {
        setProfileError(error.message)
        setLoading(false)
      })
    })
    return () => {
      unsubscribeProfile?.()
      unsubscribeAuth()
    }
  }, [])

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    userId: session?.user?.uid ?? null,
    profile,
    loading,
    profileError,
    refreshProfile: async () => {
      if (!session?.user?.uid) return
      try {
        const nextProfile = await getProfile(session.user.uid)
        setProfile(nextProfile)
        setProfileError(nextProfile ? '' : 'Profile is missing for this Firebase account.')
      } catch (error) {
        setProfileError(error.message)
      }
    },
    signOut: async () => { if (auth) await firebaseSignOut(auth) },
  }), [session, profile, loading, profileError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
