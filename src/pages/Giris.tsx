import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { MailCheck, TriangleAlert } from 'lucide-react'
import { BrandLogo, Button } from '../ui'
import { DEMO_MODE, supabaseConfigured } from '../lib/supabase'
import { DEMO_ACCOUNTS, authErrorText, homePath, useAuth } from '../lib/auth'
import { FullScreenSpinner } from '../lib/guards'

const inputCls =
  'mt-1.5 block h-[52px] w-full rounded-xl border border-[#E2DBD7] bg-surface px-3.5 text-[16px] font-normal text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20'

type Mode = 'login' | 'signup'

const STEPS = [
  'Saat gelince istasyon öter, telefonunuza bildirim gelir.',
  'Kartınızı okutunca yalnızca o saatin bölmesi açılır.',
  'İlacın alındığı ve suyla içildiği yakınınıza anında iletilir.',
]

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
    <div className="flex min-h-dvh flex-col bg-[#F6F2EF] lg:flex-row">
      {/* Sol koyu marka paneli */}
      <section className="flex flex-col justify-between gap-6 bg-[#1E1817] px-6 py-7 text-white lg:w-[46%] lg:px-14 lg:py-12">
        <div className="flex items-center gap-3">
          <BrandLogo size={40} />
          <span className="font-display text-[20px] font-bold tracking-tight">HapFound</span>
        </div>

        <div className="my-auto max-w-lg py-2 lg:py-6">
          <h1 className="font-display text-[32px] font-extrabold leading-[1.06] sm:text-[42px] lg:text-[52px]">
            İlacınız doğru saatte, doğru kişiye, <span className="text-[#F97066]">doğrulanarak.</span>
          </h1>
        </div>

        <div className="hidden flex-col gap-3.5 border-t border-white/10 pt-6 lg:flex">
          {STEPS.map((text, idx) => (
            <div key={text} className="flex items-center gap-3 text-[15px] text-[#E9E3E0]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white/35 text-[14px] font-bold text-white">
                {idx + 1}
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Sağ form alanı */}
      <main className="pb-safe flex flex-1 items-center justify-center px-5 py-8 lg:px-10">
        <div className="w-full max-w-[440px] space-y-5">
          <div>
            <h2 className="font-display text-[28px] font-bold lg:text-[32px]">Hoş geldiniz</h2>
            <p className="mt-1 text-body text-ink-muted">Hesabınıza giriş yapın ya da yeni hesap oluşturun.</p>
          </div>

          {!supabaseConfigured && (
            <div className="flex items-start gap-2 rounded-xl bg-status-open-soft px-3.5 py-2.5 text-meta text-status-open-ink">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Supabase bağlantısı yok: .env dosyasına VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ekleyin.
            </div>
          )}

          {/* Giriş / Kayıt sekmeleri */}
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-[14px] bg-[#EBE5E1] p-1">
            {(['login', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`min-h-[44px] rounded-[10px] text-[15px] transition-all ${
                  mode === m ? 'bg-surface font-bold text-ink shadow-card' : 'font-semibold text-ink-muted hover:text-ink'
                }`}
              >
                {m === 'login' ? 'Giriş yap' : 'Kayıt ol'}
              </button>
            ))}
          </div>

          {confirmSent ? (
            <div className="flex flex-col items-center rounded-card border border-line bg-surface px-5 py-6 text-center shadow-card">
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
            <form onSubmit={onSubmit} className="space-y-3.5" noValidate={false}>
              {mode === 'signup' && (
                <label className="block text-[15px] font-semibold">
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
              <label className="block text-[15px] font-semibold">
                E-posta
                <input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoCapitalize="none"
                  placeholder="ornek@eposta.com"
                  required
                  className={inputCls}
                />
              </label>
              <label className="block text-[15px] font-semibold">
                Şifre
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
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

              <Button type="submit" size="lg" block className="!mt-5" loading={busy === 'form'} disabled={busy !== null}>
                {mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}
              </Button>
            </form>
          )}

          {DEMO_MODE && (
            <>
              <div className="flex items-center gap-3 text-[13px] font-semibold text-ink-faint">
                <span className="h-px flex-1 bg-[#E2DBD7]" />
                ya da demo hesabıyla deneyin
                <span className="h-px flex-1 bg-[#E2DBD7]" />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => demoLogin('patient')}
                  className="flex min-h-[64px] items-center gap-3 rounded-[14px] border border-[#E2DBD7] bg-surface px-3.5 py-3 text-left transition-colors hover:border-accent/50 disabled:opacity-50"
                >
                  <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[#FEE4E2] text-[14px] font-bold text-accent-ink">
                    {busy === 'patient' ? '…' : 'AY'}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-ink">Ayşe (hasta)</span>
                    <span className="block text-[13px] text-ink-faint">Hasta ekranı</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => demoLogin('caregiver')}
                  className="flex min-h-[64px] items-center gap-3 rounded-[14px] border border-[#E2DBD7] bg-surface px-3.5 py-3 text-left transition-colors hover:border-ink/40 disabled:opacity-50"
                >
                  <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[#EBE5E1] text-[14px] font-bold text-ink">
                    {busy === 'caregiver' ? '…' : 'MY'}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-ink">Mehmet (takipçi)</span>
                    <span className="block text-[13px] text-ink-faint">Takipçi ekranı</span>
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
