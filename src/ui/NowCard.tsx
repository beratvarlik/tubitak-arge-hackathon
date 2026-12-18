import {
  BellRing,
  CircleCheck,
  CircleX,
  Clock,
  CreditCard,
  GlassWater,
  LoaderCircle,
  PackageOpen,
  PartyPopper,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import type { NowCardState, NowMode } from '../lib/doseView'
import { formatDuration, withLocative } from '../lib/time'

type Look = {
  cls: string
  icon: LucideIcon
  badge: string
  message: (s: NowCardState) => string
  /** Takipçi bakışında farklı cümle */
  caregiver?: (s: NowCardState) => string
}

/** Renk kuralı: kırmızı yalnızca dikkat gerektiren kritik anlar için; tamamlanan işler yeşil, bekleyenler sade kart. */
const LOOKS: Record<NowMode, Look> = {
  next: {
    cls: 'bg-surface text-ink border border-line',
    icon: Clock,
    badge: 'Sıradaki ilaç',
    message: (s) => `${formatDuration(s.msLeft ?? 0)} kaldı`,
  },
  alerting: {
    cls: 'bg-[#FEF3F2] text-ink border border-[#FECDCA]',
    icon: BellRing,
    badge: 'İlaç zamanı',
    message: () => 'İstasyona gidip kartınızı okutun.',
    caregiver: () => 'İstasyon uyarıyor, kartın okutulması bekleniyor.',
  },
  denied: {
    cls: 'bg-accent-hover text-white',
    icon: CreditCard,
    badge: 'Kart tanınmadı',
    message: () => 'Bu kart size ait değil. Lütfen kendi kartınızı okutun.',
    caregiver: () => 'Tanınmayan bir kart okutuldu, bölme açılmadı.',
  },
  dispensing: {
    cls: 'bg-surface text-ink border border-dark',
    icon: LoaderCircle,
    badge: 'Bölme açılıyor',
    message: () => 'Kartınız tanındı, bölmeniz açılıyor…',
    caregiver: () => 'Kart tanındı, bölme açılıyor…',
  },
  pickup: {
    cls: 'bg-surface text-ink border border-dark',
    icon: PackageOpen,
    badge: 'Bölme açık',
    message: () => 'İlacınızı alın.',
    caregiver: () => 'Bölme açık, ilacın alınması bekleniyor.',
  },
  water: {
    cls: 'bg-status-water-soft text-status-water-ink border border-[#FDE68A]',
    icon: GlassWater,
    badge: 'Su bekleniyor',
    message: () => 'İlacınızı bir bardak suyla için.',
    caregiver: () => 'İlaç alındı, suyla içilmesi bekleniyor.',
  },
  done: {
    cls: 'bg-status-done text-white',
    icon: CircleCheck,
    badge: 'Tamamlandı',
    message: () => 'Tamamlandı, teşekkürler!',
    caregiver: () => 'Doz tamamlandı.',
  },
  missed: {
    cls: 'bg-accent-hover text-white',
    icon: CircleX,
    badge: 'Kaçırıldı',
    message: () => 'Bu doz kaçırıldı.',
  },
  blocked: {
    cls: 'bg-accent-hover text-white',
    icon: ShieldAlert,
    badge: 'Engellendi',
    message: (s) => (s.takenAt ? `Bu dozu ${withLocative(s.takenAt)} zaten aldınız.` : 'Bu dozu bugün zaten aldınız.'),
    caregiver: (s) =>
      s.takenAt ? `İkinci doz denemesi engellendi. İlk doz ${withLocative(s.takenAt)} alınmıştı.` : 'İkinci doz denemesi engellendi.',
  },
  allDone: {
    cls: 'bg-status-done-soft text-status-done-ink',
    icon: PartyPopper,
    badge: 'Bugün',
    message: () => 'Bugün başka ilacınız yok.',
    caregiver: () => 'Bugün başka doz yok.',
  },
  none: {
    cls: 'bg-surface text-ink border border-line',
    icon: Clock,
    badge: 'İlaç programı',
    message: () => 'Henüz bir ilaç programınız yok.',
    caregiver: () => 'İlaç programı henüz oluşturulmadı.',
  },
}

export function NowCard({ state, perspective = 'patient' }: { state: NowCardState; perspective?: 'patient' | 'caregiver' }) {
  const look = LOOKS[state.mode]
  const message = (perspective === 'caregiver' && look.caregiver) || look.message
  const Icon = look.icon
  const v = state.view
  const title = v ? `${v.med.label} ilacı · ${v.med.dose_time}` : state.mode === 'allDone' ? 'Hepsi bu kadar' : 'HapFound'

  return (
    <section
      aria-live="polite"
      aria-label="Şu anki durum"
      className={`rounded-[20px] p-6 shadow-card transition-colors duration-300 lg:p-7 ${look.cls}`}
    >
      <div className="flex items-center gap-2 text-lead font-semibold opacity-90">
        <Icon className={`size-6 shrink-0 ${state.mode === 'dispensing' ? 'animate-spin' : ''}`} aria-hidden />
        {look.badge}
      </div>
      <p className="font-display mt-3 text-display">{title}</p>
      {v && <p className="mt-1 text-lead opacity-85">{v.med.drug_name}</p>}
      <p className="mt-4 border-t border-current/10 pt-3 text-title">{message(state)}</p>
    </section>
  )
}
