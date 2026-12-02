import { createContext, useContext, useEffect, useState } from 'react'
import { getUser, hasSession, logout, onAuthChange, restoreSession } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getUser())
  // Пока пробуем восстановить сессию по refresh token, не показываем «Войти» лишний раз.
  const [ready, setReady] = useState(!hasSession())

  useEffect(() => {
    const unsubscribe = onAuthChange(setUser)
    if (hasSession()) {
      restoreSession().finally(() => setReady(true))
    }
    return unsubscribe
  }, [])

  return <AuthContext.Provider value={{ user, ready, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
