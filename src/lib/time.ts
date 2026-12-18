/**
 * Zaman yardımcıları. Cihaz Türkiye saatiyle (UTC+3) çalışır ve dose_key bu güne göre
 * üretilir; tarayıcının saat dilimi ne olursa olsun aynı günü kullanmak için Europe/Istanbul.
 */
const TZ = 'Europe/Istanbul'

function parts(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  )
  return p as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>
}

/** "2026-12-18" (Türkiye'ye göre bugün) */
export function istanbulDay(d = new Date()) {
  const p = parts(d)
  return `${p.year}-${p.month}-${p.day}`
}

/** "08:12" (Türkiye saati) */
export function istanbulHHMM(d: Date | string | number = new Date()) {
  const p = parts(new Date(d))
  return `${p.hour}:${p.minute}`
}

/** Bugünün başlangıcı, ISO — sorgu filtresi için */
export const istanbulDayStartIso = (day = istanbulDay()) => `${day}T00:00:00+03:00`

/** "08:00" (bugün, Türkiye) → epoch ms */
export const todayAt = (hhmm: string, day = istanbulDay()) => new Date(`${day}T${hhmm}:00+03:00`).getTime()

/** dose_key: '2026-12-18_slot1' */
export const doseKeyFor = (slot: number, day = istanbulDay()) => `${day}_slot${slot}`

/** "2 sa 14 dk", "14 dk", "1 dk'dan az" */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 60000))
  if (total < 1) return "1 dk'dan az"
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} dk`
  return m === 0 ? `${h} sa` : `${h} sa ${m} dk`
}

/**
 * Saatten sonra gelen bulunma eki: "08:12'de", "08:30'da", "08:40'ta", "08:03'te".
 * Saat okunuşunun son sözcüğüne göre (dakika 0 ise saat okunur).
 */
export function withLocative(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const n = m === 0 ? h : m
  const units = ['', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'] // bir iki üç dört beş altı yedi sekiz dokuz
  const tens = ['da', 'da', 'de', 'da', 'ta', 'de'] // sıfır on yirmi otuz kırk elli
  const suffix = n % 10 !== 0 ? units[n % 10] : tens[Math.floor(n / 10)]
  return `${hhmm}'${suffix}`
}
