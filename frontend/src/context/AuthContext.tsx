import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { loginRequest, signUpRequest } from '../api/auth'
import { TOKEN_STORAGE_KEY } from '../api/client'
import { fetchCurrentUser } from '../api/users'
import type { User, UserSignUp } from '../types/user'

interface AuthContextValue {
  user: User | null
  token: string | null
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  signUp: (payload: UserSignUp) => Promise<void>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY))
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)))

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    setToken(null)
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const refreshUser = useCallback(async () => {
    const me = await fetchCurrentUser()
    setUser(me)
  }, [])

  useEffect(() => {
    if (!token) {
      setIsLoading(false)
      setUser(null)
      return
    }
    let cancelled = false
    setIsLoading(true)
    fetchCurrentUser()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch(() => {
        if (!cancelled) logout()
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, logout])

  useEffect(() => {
    const handleUnauthorized = () => logout()
    window.addEventListener('ppm:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('ppm:unauthorized', handleUnauthorized)
  }, [logout])

  const login = useCallback(async (username: string, password: string) => {
    const res = await loginRequest(username, password)
    localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token)
    setToken(res.access_token)
    const me = await fetchCurrentUser()
    setUser(me)
  }, [])

  const signUp = useCallback(async (payload: UserSignUp) => {
    const res = await signUpRequest(payload)
    localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token)
    setToken(res.access_token)
    const me = await fetchCurrentUser()
    setUser(me)
  }, [])

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, signUp, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
