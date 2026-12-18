import type { ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut, TriangleAlert, type LucideIcon } from 'lucide-react'
import { BrandLogo, OnlineBadge } from '../ui'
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

function getInitials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'HF'
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR')
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase('tr-TR')
}

/**
 * Tek kabuk, iki yerleşim:
 *  - Telefon (<1024 px): üstte başlık, altta sekme çubuğu, güvenli alan boşlukları.
 *  - Masaüstü (≥1024 px): 232 px koyu menü | içerik | 340 px canlı olay paneli.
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
      className={`${role === 'patient' ? 'role-patient' : 'role-caregiver'} text-body min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[232px_minmax(0,1fr)_340px]`}
    >
      {/* Masaüstü koyu sol menü */}
      <aside className="hidden flex-col bg-[#1E1817] px-3.5 py-5 text-white lg:flex">
        <div className="mb-7 flex items-center gap-2.5 px-1.5">
          <BrandLogo size={34} />
          <span className="font-display text-[19px] font-bold tracking-tight text-white">HapFound</span>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[15px] transition-colors ${
                  isActive
                    ? 'bg-white/10 font-semibold text-white'
                    : 'font-medium text-dark-ink hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <item.icon className="size-[18px] shrink-0" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2.5 border-t border-white/10 px-1.5 pt-3.5">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-dark-soft text-[13px] font-semibold text-white">
            {getInitials(profile?.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-semibold text-white">{profile?.full_name || 'HapFound'}</div>
            <div className="text-[12px] text-dark-ink">{roleLabel}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Çıkış yap"
            title="Çıkış yap"
            className="grid size-11 shrink-0 place-items-center rounded-[10px] text-dark-ink transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="size-[18px]" aria-hidden />
          </button>
        </div>
      </aside>

      {/* İçerik sütunu */}
      <div className="flex min-h-dvh flex-col bg-[#F6F2EF] lg:min-h-0 lg:overflow-y-auto">
        {/* Telefon başlığı */}
        <header className="pt-safe sticky top-0 z-20 border-b border-[#EFE9E6] bg-surface/95 backdrop-blur lg:hidden">
          <div className="px-gutter flex h-14 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size={32} />
              <span className="font-display truncate text-lead font-bold">{current?.label ?? 'HapFound'}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {demoMode && <DemoTag />}
              <OnlineBadge lastSeen={lastSeen} />
            </div>
          </div>
        </header>

        {/* Masaüstü başlığı */}
        <header className="hidden items-center justify-between gap-4 px-7 pb-2 pt-7 lg:flex">
          <h1 className="text-title">{current?.label ?? 'HapFound'}</h1>
          <div className="flex items-center gap-2">
            {demoMode && <DemoTag />}
            <OnlineBadge lastSeen={lastSeen} showAgo />
          </div>
        </header>

        {!supabaseConfigured && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-status-open-soft px-3 py-2 text-meta text-status-open-ink lg:mx-7">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Supabase bağlantısı yok: .env dosyasına VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ekleyin.
          </div>
        )}

        {banner && <div className="px-gutter space-y-3 pt-4 empty:hidden lg:px-7">{banner}</div>}

        <main className="px-gutter flex-1 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-4 lg:px-7 lg:pb-10">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Masaüstü sağ canlı olay paneli — telefonda hiç bağlanmaz */}
      {isDesktop && (
        <aside className="hidden min-h-0 flex-col border-l border-[#EFE9E6] bg-surface lg:flex" aria-label="Canlı olaylar">
          {aside}
        </aside>
      )}

      {/* Telefon alt sekme çubuğu */}
      <nav
        className="pb-safe pl-safe pr-safe fixed inset-x-0 bottom-0 z-20 border-t border-[#EFE9E6] bg-surface/95 backdrop-blur lg:hidden"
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
                } ${isActive ? 'text-[#B42318]' : 'text-ink-faint'}`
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

function DemoTag() {
  return (
    <span
      className="rounded-full bg-accent-soft px-2.5 py-0.5 text-meta font-semibold text-accent-ink"
      title="Demo modu: hatırlatma 1 dk, kaçırma 2 dk sonra"
    >
      Demo modu
    </span>
  )
}
