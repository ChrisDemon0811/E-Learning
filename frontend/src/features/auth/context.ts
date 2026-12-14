import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from './types'

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated' | 'blocked' | 'error'
export interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  profile: Profile | null
  message: string | null
  recovery: boolean
  refreshProfile: () => void
  signOut: () => Promise<void>
}
export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is required')
  return context
}
