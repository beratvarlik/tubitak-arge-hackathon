import type { DoseStatus } from './status'
import type { Device, DeviceEvent, DoseInstance, Medication } from './patientToday'
import { doseKeyFor, istanbulHHMM, todayAt } from './time'

/** Uyarı penceresi: saati geçen ama cihazdan olay gelmeyen doz bu süre "uyarılıyor" gösterilir */
const ALERT_WINDOW_MS = 30 * 60_000

export type DoseView = {
  med: Medication
  key: string
  row: DoseInstance | undefined
  status: DoseStatus
  takenAt?: string // "08:12"
  delayMin?: number
  water: boolean
}

/** Her aktif ilaç için bugünkü durum. Durumun kaynağı cihaz olaylarıyla güncellenen dose_instances. */
export function buildDoseViews(meds: Medication[], doses: Record<string, DoseInstance>, day: string, now: number): DoseView[] {
  return meds
    .filter((m) => m.active)
    .map((med) => {
      const key = doseKeyFor(med.slot, day)
      const row = doses[key]
      let status: DoseStatus = row?.status ?? 'pending'
      // Saat geldi ama cihazdan henüz olay yok: kart mavi olsun (alındı DEMİYORUZ, yalnızca "zamanı geldi")
      if (status === 'pending') {
        const due = todayAt(med.dose_time, day)
        if (now >= due && now - due < ALERT_WINDOW_MS) status = 'alerting'
      }
      return {
        med,
        key,
        row,
        status,
        takenAt: row?.taken_at ? istanbulHHMM(row.taken_at) : undefined,
        delayMin: row?.delay_min ?? undefined,
        water: row?.water_confirmed ?? false,
      }
    })
}

// ---------------------------------------------------------------------------
// Büyük "Şu an" kartı
// ---------------------------------------------------------------------------
export type NowMode =
  | 'next' // sıradaki doz, geri sayım
  | 'alerting' // mavi: kartınızı okutun
  | 'denied' // kırmızı: kart tanınmadı
  | 'dispensing' // sarı: bölme açılıyor
  | 'pickup' // sarı: ilacınızı alın
  | 'water' // turkuaz: suyla için
  | 'done' // yeşil: tamamlandı
  | 'missed' // kırmızı: kaçırıldı
  | 'blocked' // kırmızı: zaten aldınız
  | 'allDone' // bugün başka doz yok
  | 'none' // ilaç programı yok

export type NowCardState = { mode: NowMode; view: DoseView | null; takenAt?: string; msLeft?: number }

const DEVICE_STATE_MODE: Record<string, NowMode> = {
  ALERTING: 'alerting',
  DENIED: 'denied',
  DISPENSING: 'dispensing',
  WAIT_PICKUP: 'pickup',
  WAIT_WATER: 'water',
  DONE: 'done',
  MISSED: 'missed',
  ALREADY_TAKEN: 'blocked',
}

/** Bitmiş bir adım kartta bu kadar süre kalır, sonra sıradaki doza geçilir */
const LINGER_MS: Record<string, number> = { DOSE_COMPLETED: 2 * 60_000, DOSE_MISSED: 2 * 60_000, DOUBLE_DOSE_BLOCKED: 60_000 }
const LINGER_MODE: Record<string, NowMode> = { DOSE_COMPLETED: 'done', DOSE_MISSED: 'missed', DOUBLE_DOSE_BLOCKED: 'blocked' }

export function pickNow(
  views: DoseView[],
  events: DeviceEvent[],
  device: Device | null,
  deviceOnline: boolean,
  now: number,
): NowCardState {
  if (views.length === 0) return { mode: 'none', view: null }
  const bySlot = (slot: number | null) => views.find((v) => v.med.slot === slot) ?? null
  const blockedTakenAt = (v: DoseView | null) => {
    const ev = [...events].reverse().find((e) => e.type === 'DOUBLE_DOSE_BLOCKED' && e.slot === v?.med.slot)
    return v?.takenAt ?? (ev?.payload?.taken_at as string | undefined)
  }

  // 1) Cihazın anlık durumu (en hızlı sinyal: olaydan ~1 sn önce gelir)
  if (deviceOnline && device?.state && device.state !== 'IDLE' && device.current_slot) {
    const mode = DEVICE_STATE_MODE[device.state]
    const view = bySlot(device.current_slot)
    if (mode && view) return { mode, view, takenAt: mode === 'blocked' ? blockedTakenAt(view) : undefined }
  }

  // 2) Az önce biten adım kartta biraz kalsın
  const last = [...events].reverse().find((e) => LINGER_MS[e.type])
  if (last && now - Date.parse(last.device_time) < LINGER_MS[last.type]) {
    const view = bySlot(last.slot)
    if (view) {
      const mode = LINGER_MODE[last.type]
      return { mode, view, takenAt: mode === 'blocked' ? blockedTakenAt(view) : undefined }
    }
  }

  // 3) Süren bir doz (cihaz çevrimdışıysa da veritabanındaki son durum)
  const active = views.filter((v) => ['alerting', 'dispensed', 'taken'].includes(v.status))
  if (active.length) {
    const v = active.at(-1)!
    const mode: NowMode = v.status === 'taken' ? 'water' : v.status === 'dispensed' ? 'pickup' : 'alerting'
    return { mode, view: v }
  }

  // 4) Sıradaki doz
  const nowHHMM = istanbulHHMM(now)
  const next = views.find((v) => v.status === 'pending' && v.med.dose_time > nowHHMM)
  if (next) return { mode: 'next', view: next, msLeft: todayAt(next.med.dose_time) - now }

  return { mode: 'allDone', view: null }
}
