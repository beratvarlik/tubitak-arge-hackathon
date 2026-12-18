import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ChevronRight, HeartHandshake, LoaderCircle, TriangleAlert, UserRound } from 'lucide-react'
import { authErrorText, homePath, useAuth, type Role } from '../lib/auth'

const CARDS: { role: Role; icon: typeof UserRound; title: string; text: string }[] = [
  { role: 'patient', icon: UserRound, title: 'Ben hastayım', text: 'İlaç saatimde hatırlatma almak ve dozlarımı görmek istiyorum.' },
  {
    role: 'caregiver',
    icon: HeartHandshake,
    title: 'Bir yakınımı takip ediyorum',
    text: 'Yakınımın ilaçlarını canlı izlemek ve uyarı almak istiyorum.',
  },
]

/** RequireAuth içinde açılır. Rol bir kez seçilir. */
export default function RolSec() {
  const { profile, setRole } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<Role | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (profile?.role) return <Navigate to={homePath(profile)} replace />

  const choose = async (role: Role) => {
    setBusy(role)
    setError(null)
    try {
      await setRole(role)
      navigate(role === 'patient' ? '/hasta' : '/takipci', { replace: true })
    } catch (e) {
      setError(authErrorText(e))
      setBusy(null)
    }
  }

  const firstName = profile?.full_name.split(' ')[0]

  return (
    <div className="role-patient text-body pt-safe pb-safe grid min-h-dvh place-items-center bg-canvas px-4 py-8">
      <div className="w-full max-w-2xl">
        <h1 className="text-center text-title">{firstName ? `Hoş geldiniz, ${firstName}` : 'Hoş geldiniz'}</h1>
        <p className="mb-6 mt-1 text-center text-ink-muted">Uygulamayı nasıl kullanacaksınız?</p>

        <div className="grid gap-4 md:grid-cols-2">
          {CARDS.map((c) => (
            <button
              key={c.role}
              onClick={() => choose(c.role)}
              disabled={busy !== null}
              className="group flex min-h-[160px] flex-col rounded-card border-2 border-line bg-surface p-6 text-left shadow-card transition-colors hover:border-accent disabled:opacity-60"
            >
              <c.icon className="mb-3 size-10 text-accent" aria-hidden />
              <span className="flex w-full items-center justify-between gap-2 text-lead font-bold">
                {c.title}
                {busy === c.role ? (
                  <LoaderCircle className="size-6 shrink-0 animate-spin text-accent" aria-label="Kaydediliyor" />
                ) : (
                  <ChevronRight className="size-6 shrink-0 text-ink-faint group-hover:text-accent" aria-hidden />
                )}
              </span>
              <span className="mt-1 text-ink-muted">{c.text}</span>
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-status-danger-soft px-3 py-2 text-status-danger-ink">
            <TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
