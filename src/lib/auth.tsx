import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { AccountType, Lang, Profile } from './types'

interface SignUpInput {
  email: string
  password: string
  username?: string
  fullName?: string
  language: Lang
  accountType: AccountType
}

interface AuthValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  accountType: AccountType | null
  loading: boolean
  isStaff: boolean
  isAdmin: boolean
  signUp: (input: SignUpInput) => Promise<{ error: string | null; needsConfirmation: boolean }>
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  claimAdmin: (code: string) => Promise<{ ok: boolean; error?: string; retryAfter?: number }>
  setAccountType: (accountType: AccountType) => Promise<{ error: string | null }>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setProfile((data as Profile | null) ?? null)
  }, [])

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      if (active) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setTimeout(() => {
        void loadProfile(next?.user.id)
      }, 0)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signUp: AuthValue['signUp'] = useCallback(async ({ email, password, username, fullName, language, accountType }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: username?.trim().toLowerCase() || undefined,
          full_name: fullName?.trim() || undefined,
          language,
          account_type: accountType,
        },
        emailRedirectTo: window.location.origin,
      },
    })
    if (error) return { error: error.message, needsConfirmation: false }
    // Supabase hides "email already registered" behind a fake success: the user comes back with no identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { error: 'User already registered', needsConfirmation: false }
    }
    return { error: null, needsConfirmation: !data.session }
  }, [])

  const signIn: AuthValue['signIn'] = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user.id)
  }, [loadProfile, session?.user.id])

  // Account type is presentation data only. Payment authorization is enforced
  // by PostgreSQL RLS and server-side payment RPCs using order parties.
  const setAccountType = useCallback(async (accountType: AccountType) => {
    const { error } = await supabase.auth.updateUser({ data: { account_type: accountType } })
    return { error: error?.message ?? null }
  }, [])

  // The code is verified on the server only; it is never stored or compared in the browser.
  const claimAdmin: AuthValue['claimAdmin'] = useCallback(
    async (code) => {
      const { data, error } = await supabase.rpc('claim_admin_role', { p_code: code })
      if (error || !data) return { ok: false, error: 'failed' }
      const r = data as { ok: boolean; error?: string; retry_after?: number }
      if (r.ok) {
        const { data: u } = await supabase.auth.getUser()
        await loadProfile(u.user?.id)
      }
      return { ok: r.ok, error: r.error, retryAfter: r.retry_after }
    },
    [loadProfile],
  )

  const value = useMemo<AuthValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      accountType:
        session?.user.user_metadata?.account_type === 'buyer' ||
        session?.user.user_metadata?.account_type === 'developer' ||
        session?.user.user_metadata?.account_type === 'organization'
          ? session.user.user_metadata.account_type
          : null,
      loading,
      isStaff: profile?.role === 'admin' || profile?.role === 'moderator',
      isAdmin: profile?.role === 'admin',
      signUp,
      signIn,
      signOut,
      refreshProfile,
      claimAdmin,
      setAccountType,
    }),
    [session, profile, loading, signUp, signIn, signOut, refreshProfile, claimAdmin, setAccountType],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
