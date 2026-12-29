import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeWorkspace } from '../lib/firebase.js'

export function useWorkspaceData() {
  const { profile } = useAuth()
  const [data, setData] = useState({ tasks: [], projects: [], members: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile || profile.approval_status !== 'approved') {
      setData({ tasks: [], projects: [], members: [] })
      setLoading(false)
      return undefined
    }
    setLoading(true)
    setError('')
    return subscribeWorkspace(profile.role === 'admin', (nextData) => {
      setData(nextData)
      setLoading(false)
      setError('')
    }, (subscribeError) => {
      setError(subscribeError.message)
      setLoading(false)
    })
  }, [profile?.id, profile?.role, profile?.approval_status])

  return { ...data, loading, error, refresh: async () => {} }
}
