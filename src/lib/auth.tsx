import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { forgetThisDevice } from './push'
import { supabase } from './supabase'

export type Role = 'patient' | 'caregiver'

export type Profile = {
  id: string
  full_name: string
  birth_year: number | null
  role: Role | null
}

/** seed.sql ile aynı demo hesapları */
export const DEMO_ACCOUNTS = {
  patient: { email: 'ayse.demo@example.com', password: 'Demo1234!', name: 'Ayşe', label: 'hasta' },
  caregiver: { email: 'mehmet.demo@example.com', password: 'Demo1234!', name: 'Mehmet', label: 'takipçi' },
} as const

type Status = 'loading' | 'signedOut' | 'signedIn' | 'error'

type AuthValue = {
  status: Status
  session: Session | null
  profile: Profile | null
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean }>
  signOut: () => Promise<void>
  setRole: (role: Role) => Promise<void>
  reloadProfile: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı')
  return ctx
}

/** Role göre ana sayfa; rol seçilmediyse rol seçimi. */
export function homePath(profile: Profile | null) {
  if (profile?.role === 'patient') return '/hasta'
  if (profile?.role === 'caregiver') return '/takipci'
  return '/rol-sec'
}

/** Supabase hata mesajlarını Türkçeye çevir. */
export function authErrorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/invalid login credentials/i.test(msg)) return 'E-posta veya şifre hatalı.'
  if (/already registered|already exists/i.test(msg)) return 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin.'
  if (/email not confirmed/i.test(msg)) return 'E-posta adresiniz henüz doğrulanmamış. Gelen kutunuzu kontrol edin.'
  if (/password should be at least|weak password/i.test(msg)) return 'Şifre en az 6 karakter olmalı.'
  if (/invalid email|unable to validate email/i.test(msg)) return 'Geçerli bir e-posta adresi girin.'
  if (/rate limit|too many/i.test(msg)) return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.'
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.'
  return 'Bir sorun oluştu. Lütfen tekrar deneyin.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined: oturum henüz okunmadı
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileState, setProfileState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    // Not: bu callback içinde başka supabase çağrısı beklenmez (kilitlenme riski); profil ayrı efektte yüklenir.
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const metaName = (session?.user.user_metadata?.full_name as string | undefined) ?? ''

  const loadProfile = useCallback(async (uid: string, fallbackName: string) => {
    setProfileState('loading')
    setError(null)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, birth_year, role')
        .eq('id', uid)
        .maybeSingle()
      if (error) throw error
      if (data) {
        setProfile(data as Profile)
      } else {
        // Profil yoksa (trigger kurulmadan açılmış hesap) oluştur
        const { data: created, error: insErr } = await supabase
          .from('profiles')
          .insert({ id: uid, full_name: fallbackName })
          .select('id, full_name, birth_year, role')
          .single()
        if (insErr) throw insErr
        setProfile(created as Profile)
      }
      setProfileState('ready')
    } catch (e) {
      setError(authErrorText(e))
      setProfileState('error')
    }
  }, [])

  // Token yenilense de aynı kullanıcı için profil tekrar çekilmez
  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileState('idle')
      return
    }
    loadProfile(userId, metaName)
    // metaName bilerek bağımlılık değil: yalnızca kullanıcı değişince yükle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loadProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw error
  }, [])

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    })
    if (error) throw error
    // Supabase'de "Confirm email" açıksa oturum gelmez
    return { needsConfirmation: !data.session }
  }, [])

  const signOut = useCallback(async () => {
    await forgetThisDevice() // oturum kapanmadan önce: bu telefon artık bu hesabın bildirimlerini almasın
    await supabase.auth.signOut()
    setSession(null)
  }, [])

  const setRole = useCallback(
    async (role: Role) => {
      if (!userId) throw new Error('Oturum yok')
      const { data, error } = await supabase
        .from('profiles')
        .update({ role })
        .eq('id', userId)
        .select('id, full_name, birth_year, role')
        .single()
      if (error) throw error
      setProfile(data as Profile)
    },
    [userId],
  )

  const reloadProfile = useCallback(() => {
    if (userId) loadProfile(userId, metaName)
  }, [userId, metaName, loadProfile])

  const status: Status =
    session === undefined
      ? 'loading'
      : session === null
        ? 'signedOut'
        : profileState === 'error'
          ? 'error'
          : profileState === 'ready'
            ? 'signedIn'
            : 'loading'

  const value = useMemo<AuthValue>(
    () => ({ status, session: session ?? null, profile, error, signIn, signUp, signOut, setRole, reloadProfile }),
    [status, session, profile, error, signIn, signUp, signOut, setRole, reloadProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
