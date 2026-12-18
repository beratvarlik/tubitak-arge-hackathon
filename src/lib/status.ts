import {
  BellRing,
  CircleCheck,
  CircleX,
  Clock,
  GlassWater,
  PackageOpen,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'

/**
 * Arayüzde gösterilen doz durumları.
 * dose_instances.status değerleri + cihazdan gelen "engellendi" durumu.
 */
export type DoseStatus =
  | 'pending' // Bekliyor
  | 'alerting' // Uyarılıyor
  | 'dispensed' // Bölme açık
  | 'taken' // İlaç alındı, su bekleniyor
  | 'completed' // Tamamlandı
  | 'missed' // Kaçırıldı
  | 'blocked' // Engellendi (çift doz / tanınmayan kart)

export type StatusTone = 'waiting' | 'alerting' | 'open' | 'water' | 'done' | 'danger'

type StatusMeta = { label: string; tone: StatusTone; icon: LucideIcon }

export const STATUS_META: Record<DoseStatus, StatusMeta> = {
  pending: { label: 'Bekliyor', tone: 'waiting', icon: Clock },
  alerting: { label: 'Uyarılıyor', tone: 'alerting', icon: BellRing },
  dispensed: { label: 'Bölme açık', tone: 'open', icon: PackageOpen },
  taken: { label: 'Su bekleniyor', tone: 'water', icon: GlassWater },
  completed: { label: 'Tamamlandı', tone: 'done', icon: CircleCheck },
  missed: { label: 'Kaçırıldı', tone: 'danger', icon: CircleX },
  blocked: { label: 'Engellendi', tone: 'danger', icon: ShieldAlert },
}

/** Tailwind sınıfları tam yazılmalı (purge için), bu yüzden tablo halinde. */
export const TONE_CLASSES: Record<StatusTone, { solid: string; soft: string; text: string; ring: string; dot: string }> = {
  waiting: { solid: 'bg-status-waiting text-white', soft: 'bg-status-waiting-soft', text: 'text-status-waiting-ink', ring: 'ring-status-waiting/30', dot: 'bg-status-waiting' },
  alerting: { solid: 'bg-status-alerting text-white', soft: 'bg-status-alerting-soft', text: 'text-status-alerting-ink', ring: 'ring-status-alerting/30', dot: 'bg-status-alerting' },
  open: { solid: 'bg-status-open text-status-open-ink', soft: 'bg-status-open-soft', text: 'text-status-open-ink', ring: 'ring-status-open/40', dot: 'bg-status-open' },
  water: { solid: 'bg-status-water text-status-water-ink', soft: 'bg-status-water-soft', text: 'text-status-water-ink', ring: 'ring-status-water/40', dot: 'bg-status-water' },
  done: { solid: 'bg-status-done text-white', soft: 'bg-status-done-soft', text: 'text-status-done-ink', ring: 'ring-status-done/30', dot: 'bg-status-done' },
  danger: { solid: 'bg-status-danger text-white', soft: 'bg-status-danger-soft', text: 'text-status-danger-ink', ring: 'ring-status-danger/30', dot: 'bg-status-danger' },
}
