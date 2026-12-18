/**
 * Cihaz olayı → Türkçe cümle. Tek yer: hasta ve takipçi ekranları buradan okur.
 * Not: ada göre "Hanım/Bey" gibi bir hitap türetilmez; yalnızca ad kullanılır.
 */
export type EventLike = {
  type: string
  slot: number | null
  payload: Record<string, unknown> | null
}

export type Perspective = 'patient' | 'caregiver'

/** Takipçi paneline düşen kritik olaylar (kırmızı) */
export const CRITICAL_EVENTS = new Set(['DOSE_MISSED', 'DOUBLE_DOSE_BLOCKED', 'RFID_DENIED', 'PILL_NOT_TAKEN'])

export const isCritical = (type: string) => CRITICAL_EVENTS.has(type)

type Ctx = {
  perspective: Perspective
  /** Takipçi bakışında hastanın adı (ör. "Ayşe") */
  patientName?: string
  /** slot → "Sabah" */
  labelFor: (slot: number | null) => string
}

export function eventText(e: EventLike, { perspective, patientName = 'Hasta', labelFor }: Ctx): string {
  const label = labelFor(e.slot)
  const p = e.payload ?? {}
  const you = perspective === 'patient'
  const delay = typeof p.delay_min === 'number' && p.delay_min > 0 ? ` (${p.delay_min} dk gecikmeyle)` : ''

  switch (e.type) {
    case 'REMINDER_STARTED':
      return you ? `${label} ilacınızın zamanı geldi` : `${label} ilacı zamanı, istasyon uyarıyor`
    case 'RFID_OK':
      return you ? `Kartınızı okuttunuz, ${label} bölmesi açılıyor` : `${patientName} kartını okuttu, ${label} bölmesi açılıyor`
    case 'RFID_DENIED':
      return 'İstasyonda tanınmayan bir kart okutuldu'
    case 'DOUBLE_DOSE_BLOCKED':
      return you
        ? `${label} dozunu zaten almıştınız, istasyon ikinci dozu engelledi`
        : `${patientName} ${label.toLocaleLowerCase('tr')} ilacını ikinci kez almaya çalıştı, istasyon engelledi`
    case 'COMPARTMENT_OPENED':
      return `${label} bölmesi açıldı`
    case 'PILL_TAKEN':
      return you ? 'İlacınızı bölmeden aldınız' : `${patientName} ilacı bölmeden aldı`
    case 'PILL_NOT_TAKEN':
      return 'Bölme açıldı ama ilaç alınmadı'
    case 'WATER_CONFIRMED':
      return you ? 'Suyla içtiniz' : 'Suyla içildi'
    case 'DOSE_COMPLETED':
      return p.water === false ? `${label} dozu tamamlandı, su teyidi yok${delay}` : `${label} dozu tamamlandı${delay}`
    case 'DOSE_MISSED':
      return you ? `${label} dozu kaçırıldı` : `${patientName} ${label.toLocaleLowerCase('tr')} ilacını almadı`
    default:
      return e.type
  }
}
