import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi, setUnauthorizedHandler, tokenStore } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(tokenStore.get()))

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    if (!tokenStore.get()) return
    authApi.me().then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false))
  }, [])

  const handleAuth = useCallback((res) => {
    tokenStore.set(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    isRecruiter: user?.role === 'recruiter',
    isCandidate: user?.role === 'candidate',
    login: (email, password) => authApi.login({ email, password }).then(handleAuth),
    register: (body) => authApi.register(body).then(handleAuth),
    refresh: () => authApi.me().then(setUser),
    logout,
  }), [user, loading, handleAuth, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
