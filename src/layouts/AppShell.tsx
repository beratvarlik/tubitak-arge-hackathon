import type { ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut, Pill, TriangleAlert, type LucideIcon } from 'lucide-react'
import { OnlineBadge } from '../ui'
import { supabaseConfigured } from '../lib/supabase'
import { useIsDesktop } from '../lib/hooks'
import { useAuth } from '../lib/auth'

export type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }

type Props = {
  role: 'patient' | 'caregiver'
  nav: NavItem[]
  /** Cihazın son sinyali (undefined: henüz bilinmiyor) */
  lastSeen?: string | null
  /** Cihaz demo modunda mı (kısa süreler) — başlıkta küçük etiket */
  demoMode?: boolean
  /** Masaüstü sağ panel içeriği */
  aside?: ReactNode
  /** İçeriğin üstünde, başlığın altında (uyarı bantları, hasta seçici) */
  banner?: ReactNode
  /** Verilirse <Outlet/> yerine gösterilir (ör. takip edilen hasta yokken) */
  children?: ReactNode
}

/**
 * Tek kabuk, iki yerleşim:
 *  - Telefon (<1024 px): üstte başlık, altta sekme çubuğu, güvenli alan boşlukları.
 *  - Masaüstü (≥1024 px): 240 px menü | içerik | 360 px canlı olay paneli.
 * Outlet tek kez çizilir; yerleşim CSS ile değişir.
 */
export function AppShell({ role, nav, lastSeen, demoMode = false, aside, banner, children }: Props) {
  const isDesktop = useIsDesktop()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = [...nav].sort((a, b) => b.to.length - a.to.length).find((n) => pathname.startsWith(n.to))
  const { profile, signOut } = useAuth()
  const roleLabel = role === 'patient' ? 'Hasta' : 'Takipçi'

  const logout = async () => {
    await signOut()
    navigate('/giris', { replace: true })
  }

  return (
    <div
      className={`${role === 'patient' ? 'role-patient' : 'role-caregiver'} text-body min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[240px_minmax(0,1fr)_360px]`}
    >
      {/* Masaüstü sol menü */}
      <aside className="hidden flex-col border-r border-line bg-surface lg:flex">
        <Brand name={profile?.full_name || 'İlaç İstasyonu'} subtitle={roleLabel} />
        <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-touch items-center gap-3 rounded-xl px-3 font-semibold transition-colors ${
                  isActive ? 'bg-accent-soft text-accent-ink' : 'text-ink-muted hover:bg-canvas hover:text-ink'
                }`
              }
            >
              <item.icon className="size-5" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button
          onClick={logout}
          className="m-3 flex min-h-touch items-center gap-3 rounded-xl px-3 font-semibold text-ink-muted hover:bg-canvas hover:text-ink"
        >
          <LogOut className="size-5" aria-hidden /> Çıkış yap
        </button>
      </aside>

      {/* İçerik sütunu */}
      <div className="flex min-h-dvh flex-col lg:min-h-0 lg:overflow-y-auto">
        {/* Telefon başlığı */}
        <header className="pt-safe sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur lg:hidden">
          <div className="px-gutter flex h-14 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-white">
                <Pill className="size-5" aria-hidden />
              </span>
              <span className="truncate text-lead font-bold">{current?.label ?? 'İlaç İstasyonu'}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {demoMode && <DemoTag />}
              <OnlineBadge lastSeen={lastSeen} />
            </div>
          </div>
        </header>

        {/* Masaüstü başlığı */}
        <header className="hidden items-center justify-between gap-4 px-8 pb-2 pt-7 lg:flex">
          <h1 className="text-title">{current?.label ?? 'İlaç İstasyonu'}</h1>
          <div className="flex items-center gap-2">
            {demoMode && <DemoTag />}
            <OnlineBadge lastSeen={lastSeen} showAgo />
          </div>
        </header>

        {!supabaseConfigured && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-status-open-soft px-3 py-2 text-meta text-status-open-ink lg:mx-8">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Supabase bağlantısı yok: .env dosyasına VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ekleyin.
          </div>
        )}

        {banner && <div className="px-gutter space-y-3 pt-4 empty:hidden lg:px-8">{banner}</div>}

        <main className="px-gutter flex-1 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-4 lg:px-8 lg:pb-10">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Masaüstü sağ canlı olay paneli — telefonda hiç bağlanmaz */}
      {isDesktop && (
        <aside className="hidden min-h-0 flex-col border-l border-line bg-surface lg:flex" aria-label="Canlı olaylar">
          {aside}
        </aside>
      )}

      {/* Telefon alt sekme çubuğu */}
      <nav
        className="pb-safe pl-safe pr-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
        aria-label="Ana menü"
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[13px] font-semibold ${
                  role === 'patient' ? 'min-h-[68px] text-[15px]' : ''
                } ${isActive ? 'text-accent' : 'text-ink-faint'}`
              }
            >
              <item.icon className={role === 'patient' ? 'size-7' : 'size-6'} aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

function Brand({ name, subtitle }: { name: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 px-5 py-6">
      <span className="grid size-10 place-items-center rounded-xl bg-accent text-white">
        <Pill className="size-6" aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="truncate font-bold leading-tight">{name}</div>
        <div className="text-meta text-ink-muted">İlaç İstasyonu · {subtitle}</div>
      </div>
    </div>
  )
}

function DemoTag() {
  return (
    <span
      className="rounded-full bg-accent-soft px-2 py-0.5 text-meta font-semibold text-accent-ink"
      title="Demo modu: hatırlatma 1 dk, kaçırma 2 dk sonra"
    >
      Demo modu
    </span>
  )
}
