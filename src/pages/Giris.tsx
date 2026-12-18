import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { HeartPulse, MailCheck, Pill, TriangleAlert, UserRound } from 'lucide-react'
import { Button, Card } from '../ui'
import { DEMO_MODE, supabaseConfigured } from '../lib/supabase'
import { DEMO_ACCOUNTS, authErrorText, homePath, useAuth } from '../lib/auth'
import { FullScreenSpinner } from '../lib/guards'

const inputCls =
  'mt-1 block min-h-touch w-full rounded-xl border border-line bg-surface px-3 text-body font-normal outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

type Mode = 'login' | 'signup'

export default function Giris() {
  const { status, profile, signIn, signUp } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [mode, setMode] = useState<Mode>('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<null | 'form' | 'patient' | 'caregiver'>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmSent, setConfirmSent] = useState(false)

  // Oturum açıldıysa: davet linkinden gelindiyse oraya, değilse rolüne göre panele
  if (status === 'signedIn') {
    const target = from?.startsWith('/davet/') ? from : profile?.role ? (from ?? homePath(profile)) : '/rol-sec'
    return <Navigate to={target} replace />
  }
  // İlk açılışta oturum okunurken formu göstermeyelim (yenilemede titreme olmasın)
  if (status === 'loading' && busy === null) return <FullScreenSpinner />

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
    setConfirmSent(false)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode === 'signup' && fullName.trim().length < 3) {
      setError('Lütfen adınızı ve soyadınızı yazın.')
      return
    }
    setBusy('form')
    try {
      if (mode === 'login') {
        await signIn(email, password)
      } else {
        const { needsConfirmation } = await signUp(email, password, fullName)
        if (needsConfirmation) setConfirmSent(true)
      }
    } catch (err) {
      setError(authErrorText(err))
    } finally {
      setBusy(null)
    }
  }

  const demoLogin = async (who: 'patient' | 'caregiver') => {
    setError(null)
    setBusy(who)
    try {
      await signIn(DEMO_ACCOUNTS[who].email, DEMO_ACCOUNTS[who].password)
    } catch (err) {
      setError(authErrorText(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="pt-safe pb-safe grid min-h-dvh place-items-center bg-canvas px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-accent text-white shadow-pop">
            <Pill className="size-8" aria-hidden />
          </span>
          <h1 className="text-display">İlaç İstasyonu</h1>
          <p className="mt-1 text-ink-muted">İlacınız doğru saatte, doğru kişiye, doğrulanarak.</p>
        </div>

        {!supabaseConfigured && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-status-open-soft px-3 py-2 text-meta text-status-open-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Supabase bağlantısı yok: .env dosyasına VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ekleyin.
          </div>
        )}

        <Card className="p-5">
          {/* Giriş / Kayıt sekmeleri */}
          <div role="tablist" className="mb-5 grid grid-cols-2 rounded-xl bg-canvas p-1">
            {(['login', 'signup'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`min-h-touch rounded-lg font-semibold transition-colors ${
                  mode === m ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {m === 'login' ? 'Giriş yap' : 'Kayıt ol'}
              </button>
            ))}
          </div>

          {confirmSent ? (
            <div className="flex flex-col items-center py-4 text-center">
              <MailCheck className="mb-3 size-10 text-status-done" aria-hidden />
              <p className="font-semibold">E-postanızı kontrol edin</p>
              <p className="mt-1 text-meta text-ink-muted">
                {email} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsiniz.
              </p>
              <Button variant="secondary" className="mt-4" onClick={() => switchMode('login')}>
                Giriş ekranına dön
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
              {mode === 'signup' && (
                <label className="block font-semibold">
                  Ad soyad
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                    required
                    className={inputCls}
                  />
                </label>
              )}
              <label className="block font-semibold">
                E-posta
                <input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoCapitalize="none"
                  required
                  className={inputCls}
                />
              </label>
              <label className="block font-semibold">
                Şifre
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                  className={inputCls}
                />
                {mode === 'signup' && <span className="mt-1 block text-meta font-normal text-ink-muted">En az 6 karakter</span>}
              </label>

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl bg-status-danger-soft px-3 py-2 text-meta text-status-danger-ink">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" block loading={busy === 'form'} disabled={busy !== null}>
                {mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}
              </Button>
            </form>
          )}
        </Card>

        {DEMO_MODE && (
          <Card className="mt-4 p-5">
            <p className="mb-3 text-meta font-semibold uppercase tracking-wide text-ink-faint">Demo hesapları</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="secondary"
                icon={<UserRound className="size-5" />}
                loading={busy === 'patient'}
                disabled={busy !== null}
                onClick={() => demoLogin('patient')}
              >
                Ayşe (hasta)
              </Button>
              <Button
                variant="secondary"
                icon={<HeartPulse className="size-5" />}
                loading={busy === 'caregiver'}
                disabled={busy !== null}
                onClick={() => demoLogin('caregiver')}
              >
                Mehmet (takipçi)
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
