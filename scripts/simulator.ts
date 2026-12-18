/**
 * İlaç İstasyonu — cihaz simülatörü
 *
 * Gerçek ESP32 ile BİREBİR aynı REST çağrılarını yapar (anon anahtar + x-device-id başlığı).
 * Cihaz ekibi için de başvuru kodudur: her istek aşağıdaki `rest()` fonksiyonundan geçer.
 *
 * Kullanım:
 *   npm run sim                         → cihaz gibi çalışır: heartbeat + komut bekler (DISPENSE_NOW gelince normal senaryo)
 *   npm run sim -- normal               → tam doz akışı, sonra cihaz gibi çalışmaya devam eder
 *   npm run sim -- cift-doz             → alınmış doz için kart tekrar okutulur → DOUBLE_DOSE_BLOCKED
 *   npm run sim -- yetkisiz-kart        → tanınmayan kart → RFID_DENIED, sonra doğru kartla devam
 *   npm run sim -- ilac-alinmadi        → bölme açılır, ilaç alınmaz → PILL_NOT_TAKEN
 *   npm run sim -- kacirildi            → uyarı süresi dolar → DOSE_MISSED
 *   npm run sim -- sifirla              → bugünü sıfırla (RESET_TODAY), sonra cihaz gibi çalışır
 * Cihaz gibi çalışırken ilaç saati gelince kendiliğinden öter ve kart bekler:
 *   terminalde  k  → kayıtlı kart okutulur,  y → tanınmayan kart.  Uygulamadan DISPENSE_NOW da kart sayılır.
 *   Kimse okutmazsa 30 dk (demo modunda 60 sn) sonra DOSE_MISSED.
 * Seçenekler:
 *   --slot 2     bölme (varsayılan: saati en yakın geçmiş ilaç, yoksa 1)
 *   --once       senaryo bitince çık
 *   --demo       demo modunu aç (kısa süreler: hatırlatma 1 dk, kaçırma 2 dk);  --demo-kapat  kapatır
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
if (existsSync(join(ROOT, '.env'))) process.loadEnvFile(join(ROOT, '.env'))

const SUPABASE_URL = process.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY
const DEVICE_ID = process.env.SIM_DEVICE_ID ?? 'istasyon-01'
const STATE_FILE = join(ROOT, 'scripts', '.sim-state.json')

const HEARTBEAT_MS = 10_000
const POLL_MS = 2_000
const PATIENT_UID = 'A1B2C3D4' // kayıtlı kart (hasta)
const UNKNOWN_UID = '9F8E7D6C' // anahtarlık (yetkisiz kişi)

// ---------------------------------------------------------------------------
// Terminal renkleri (LED renkleriyle aynı anlam)
// ---------------------------------------------------------------------------
const c = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  gray: '\x1b[90m', blue: '\x1b[94m', yellow: '\x1b[93m', cyan: '\x1b[96m',
  green: '\x1b[92m', red: '\x1b[91m', magenta: '\x1b[95m',
}
type DeviceState = 'IDLE' | 'ALERTING' | 'DENIED' | 'ALREADY_TAKEN' | 'DISPENSING' | 'WAIT_PICKUP' | 'WAIT_WATER' | 'DONE' | 'MISSED'
const STATE_STYLE: Record<DeviceState, [string, string]> = {
  IDLE: [c.gray, 'Bekliyor'],
  ALERTING: [c.blue, 'Uyarıyor'],
  DENIED: [c.red, 'Kart reddedildi'],
  ALREADY_TAKEN: [c.red, 'Zaten alındı'],
  DISPENSING: [c.yellow, 'Disk dönüyor'],
  WAIT_PICKUP: [c.yellow, 'Bölme açık'],
  WAIT_WATER: [c.cyan, 'Su bekleniyor'],
  DONE: [c.green, 'Tamamlandı'],
  MISSED: [c.red, 'Kaçırıldı'],
}

const clock = () => new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' })
const log = (color: string, msg: string) => console.log(`${c.dim}${clock()}${c.reset} ${color}${msg}${c.reset}`)
const info = (msg: string) => log(c.gray, msg)
const fail = (msg: string) => log(c.red, `✗ ${msg}`)

// ---------------------------------------------------------------------------
// Zaman: ESP32 NTP saatini Türkiye saatiyle (+03:00) gönderir
// ---------------------------------------------------------------------------
function istanbulParts(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  )
  return p as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>
}
/** "2026-12-18T08:12:05+03:00" — Türkiye'de yaz saati yok, ofset sabit */
const isoNow = () => { const p = istanbulParts(); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}+03:00` }
const today = () => { const p = istanbulParts(); return `${p.year}-${p.month}-${p.day}` }
const hhmm = () => { const p = istanbulParts(); return `${p.hour}:${p.minute}` }
const doseKey = (slot: number) => `${today()}_slot${slot}`
/** "11:36'da", "08:12'de" (src/lib/time.ts withLocative ile aynı kural) */
function withLocative(t: string) {
  const [h, m] = t.split(':').map(Number)
  const n = m === 0 ? h : m
  const units = ['', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da']
  const tens = ['da', 'da', 'de', 'da', 'ta', 'de']
  return `${t}'${n % 10 !== 0 ? units[n % 10] : tens[Math.floor(n / 10)]}`
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const step = () => sleep(3000 + Math.random() * 2000) // adımlar arası 3-5 sn
const rand = (a: number, b: number) => Math.round(a + Math.random() * (b - a))

// ---------------------------------------------------------------------------
// REST — ESP32'nin yapacağı çağrıların aynısı
// ---------------------------------------------------------------------------
function headers(extra: Record<string, string> = {}) {
  const h: Record<string, string> = {
    apikey: ANON_KEY!,
    'x-device-id': DEVICE_ID, // RLS: anon rol yalnızca bu cihazın satırlarına erişir
    'Content-Type': 'application/json',
    ...extra,
  }
  // Eski anon key bir JWT'dir ve Bearer olarak da gönderilebilir.
  // Yeni publishable key (sb_publishable_...) JWT değildir: yalnızca apikey başlığında gider.
  if (ANON_KEY!.startsWith('eyJ')) h.Authorization = `Bearer ${ANON_KEY}`
  return h
}

async function rest(method: string, path: string, body?: unknown, extra?: Record<string, string>) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: headers(extra),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

// ---------------------------------------------------------------------------
// Kalıcı hafıza (ESP32'de Preferences/NVS): bugün alınan dozlar
// Çift doz koruması internetsiz de çalışsın diye karar cihazda verilir.
// ---------------------------------------------------------------------------
type Memory = { date: string; taken: Record<string, string> } // slot → "08:12"
function loadMemory(): Memory {
  try {
    const m = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Memory
    if (m.date === today()) return m
  } catch { /* dosya yok */ }
  return { date: today(), taken: {} }
}
function saveMemory(m: Memory) { writeFileSync(STATE_FILE, JSON.stringify(m, null, 2)) }
let memory = loadMemory()

// ---------------------------------------------------------------------------
// Cihaz durumu
// ---------------------------------------------------------------------------
let state: DeviceState = 'IDLE'
let currentSlot: number | null = null
let demoMode = false
let busy = false
/** Saatinde ötüp kart beklerken: okunan kart buraya düşer */
let waitingCard: ((uid: string) => void) | null = null
const alertedToday = new Set<string>() // aynı doz için bir kez öt
let schedule: { slot: number; label: string; drug_name: string; dose_time: string; active: boolean }[] = []
const offlineQueue: unknown[] = []

const slotLabel = (slot: number) => schedule.find((s) => s.slot === slot)?.label ?? `Bölme ${slot}`
const slotTime = (slot: number) => schedule.find((s) => s.slot === slot)?.dose_time ?? hhmm()

async function heartbeat() {
  try {
    await rest('PATCH', `devices?id=eq.${DEVICE_ID}`, {
      last_seen: isoNow(), state, current_slot: currentSlot, rssi: rand(-72, -48),
    })
    await flushQueue()
  } catch (e) {
    fail(`Heartbeat gönderilemedi: ${(e as Error).message}`)
  }
}

/** Durum değişince LCD/LED ile aynı anda devices satırı da güncellenir (panel beklemesin). */
async function setState(next: DeviceState, slot: number | null = currentSlot) {
  state = next
  currentSlot = slot
  const [color, text] = STATE_STYLE[next]
  log(color, `● ${c.bold}${next}${c.reset}${color} — ${text}${slot ? ` (${slotLabel(slot)})` : ''}`)
  await heartbeat()
}

async function sendEvent(type: string, slot: number | null, payload: Record<string, unknown> = {}) {
  const body = { device_id: DEVICE_ID, device_time: isoNow(), type, slot, dose_key: slot ? doseKey(slot) : null, payload }
  try {
    await rest('POST', 'events', body, { Prefer: 'return=minimal' })
    log(c.magenta, `  ↑ ${type} ${c.dim}${JSON.stringify(payload)}`)
  } catch (e) {
    offlineQueue.push(body) // ESP32: bellekte kuyruğa al, bağlantı dönünce gönder
    fail(`${type} gönderilemedi, kuyruğa alındı (${offlineQueue.length}): ${(e as Error).message}`)
  }
}

async function flushQueue() {
  while (offlineQueue.length) {
    await rest('POST', 'events', offlineQueue[0], { Prefer: 'return=minimal' })
    offlineQueue.shift()
    info(`  ↑ kuyruktaki olay gönderildi (${offlineQueue.length} kaldı)`)
  }
}

async function syncSchedule() {
  schedule = await rest('POST', 'rpc/device_schedule', { p_device_id: DEVICE_ID })
  const rows = schedule.map((s) => `${s.active ? '' : c.dim}${s.slot}) ${s.label.padEnd(6)} ${s.dose_time}  ${s.drug_name}${s.active ? '' : ' (pasif)'}${c.reset}`)
  info(`İlaç programı alındı:\n          ${rows.join('\n          ') || '(boş — devices.patient_id ve medications kontrol edin)'}`)
}

/** Saati en yakın geçmiş aktif ilaç; hiç yoksa ilk ilaç. */
function defaultSlot() {
  const now = hhmm()
  const active = schedule.filter((s) => s.active)
  const past = active.filter((s) => s.dose_time <= now)
  return (past.at(-1) ?? active[0])?.slot ?? 1
}

// ---------------------------------------------------------------------------
// Senaryolar (her adım: durum → LCD/LED → olay)
// ---------------------------------------------------------------------------
async function alert(slot: number) {
  await setState('ALERTING', slot)
  info(`  🔔 buzzer + mavi LED · LCD: "İlaç zamanı: ${slotLabel(slot)} – Kartınızı okutun"`)
  await sendEvent('REMINDER_STARTED', slot, { scheduled: slotTime(slot) })
}

async function blocked(slot: number) {
  const takenAt = memory.taken[slot]
  info(`  💳 kart okundu: ${PATIENT_UID}`)
  await setState('ALREADY_TAKEN', slot)
  info(`  🔴 LCD: "Bu dozu ${withLocative(takenAt)} aldınız"`)
  await sendEvent('DOUBLE_DOSE_BLOCKED', slot, { taken_at: takenAt })
  await sleep(3000)
  await setState('IDLE', null)
}

/** Kart okutulduktan sonraki doğru akış: disk döner → ilaç alınır → su içilir. */
async function dispenseAndTake(slot: number, alertedAt: number) {
  info(`  💳 kart okundu: ${PATIENT_UID} (kayıtlı)`)
  await setState('DISPENSING', slot)
  await sendEvent('RFID_OK', slot, { uid: PATIENT_UID })
  await step()
  const steps = Math.round((slot * 2048) / 6)
  await setState('WAIT_PICKUP', slot)
  info(`  ⚙  disk ${steps}. adıma döndü · LCD: "İlacınızı alın"`)
  await sendEvent('COMPARTMENT_OPENED', slot, { steps })
  await step()
  const irBefore = rand(2700, 3100)
  await setState('WAIT_WATER', slot)
  info('  💊 hap tepsiden alındı · LCD: "Suyla için"')
  await sendEvent('PILL_TAKEN', slot, { ir_before: irBefore, ir_after: rand(600, 800) })
  memory.taken[slot] = hhmm()
  saveMemory(memory)
  await step()
  const level = rand(1700, 2000)
  info('  💧 bardaktaki su seviyesi düştü')
  await sendEvent('WATER_CONFIRMED', slot, { level_before: level, level_after: level - rand(500, 800) })
  await sleep(1000)
  const delayMin = Math.max(0, Math.round((Date.now() - alertedAt) / 60000))
  await setState('DONE', slot)
  info('  ✅ yeşil LED + kısa melodi · disk park konumuna döndü')
  await sendEvent('DOSE_COMPLETED', slot, { delay_min: delayMin, water: true })
  await sleep(3000)
  await setState('IDLE', null)
}

const scenarios: Record<string, (slot: number) => Promise<void>> = {
  async normal(slot) {
    if (memory.taken[slot]) {
      log(c.yellow, `${slotLabel(slot)} dozu bugün ${withLocative(memory.taken[slot])} alınmış; gerçek cihaz gibi çift doz engellenecek.`)
      log(c.yellow, `Baştan oynatmak için: npm run sim -- sifirla   (ya da --slot ile başka bölme)`)
      return blocked(slot)
    }
    const alertedAt = Date.now()
    await alert(slot)
    await step()
    await dispenseAndTake(slot, alertedAt)
  },

  async 'cift-doz'(slot) {
    if (!memory.taken[slot]) {
      info(`${slotLabel(slot)} dozu henüz alınmamış: önce normal akış oynatılıyor, sonra kart tekrar okutulacak.`)
      await scenarios.normal(slot)
      await step()
    }
    await blocked(slot)
  },

  async 'yetkisiz-kart'(slot) {
    if (memory.taken[slot]) return scenarios.normal(slot)
    const alertedAt = Date.now()
    await alert(slot)
    await step()
    info(`  💳 kart okundu: ${UNKNOWN_UID} (kayıtsız anahtarlık)`)
    await setState('DENIED', slot)
    info('  🔴 kırmızı LED + uzun bip')
    await sendEvent('RFID_DENIED', slot, { uid: UNKNOWN_UID })
    await sleep(1500)
    await setState('ALERTING', slot)
    await step()
    info('  …sonra Ayşe Hanım kendi kartını okutuyor')
    await dispenseAndTake(slot, alertedAt)
  },

  async 'ilac-alinmadi'(slot) {
    if (memory.taken[slot]) return scenarios.normal(slot)
    await alert(slot)
    await step()
    info(`  💳 kart okundu: ${PATIENT_UID} (kayıtlı)`)
    await setState('DISPENSING', slot)
    await sendEvent('RFID_OK', slot, { uid: PATIENT_UID })
    await step()
    await setState('WAIT_PICKUP', slot)
    await sendEvent('COMPARTMENT_OPENED', slot, { steps: Math.round((slot * 2048) / 6) })
    info(`  ⏳ hap tepside duruyor… (gerçekte ${demoMode ? '20 sn' : '2 dk'}, simülasyonda kısaltıldı)`)
    await step()
    log(c.red, '  ⚠ bekleme süresi doldu, ilaç alınmadı')
    await sendEvent('PILL_NOT_TAKEN', slot, {})
    await sleep(3000)
    await setState('IDLE', null)
  },

  async kacirildi(slot) {
    if (memory.taken[slot]) return scenarios.normal(slot)
    await alert(slot)
    info(`  ⏳ kimse kart okutmadı… (gerçekte ${demoMode ? '60 sn' : '30 dk'}, simülasyonda kısaltıldı)`)
    await step()
    await setState('MISSED', slot)
    info('  🔴 kırmızı LED · LCD: "Doz kaçırıldı"')
    await sendEvent('DOSE_MISSED', slot, { scheduled: slotTime(slot) })
    await sleep(3000)
    await setState('IDLE', null)
  },

  /** İlaç saati geldi: öt, kart bekle (gerçek cihazın asıl akışı) */
  async saat(slot) {
    const alertedAt = Date.now()
    await alert(slot)
    const timeoutMs = demoMode ? 60_000 : 30 * 60_000
    info(`  ⏳ kart bekleniyor (${demoMode ? '60 sn' : '30 dk'}) · terminalde ${c.bold}k${c.reset}${c.gray} = kayıtlı kart, ${c.bold}y${c.reset}${c.gray} = tanınmayan kart · uygulamadan "Şimdi ver" de olur`)
    while (true) {
      const left = timeoutMs - (Date.now() - alertedAt)
      const uid = left > 0
        ? await new Promise<string | null>((resolve) => {
            const t = setTimeout(() => { waitingCard = null; resolve(null) }, left)
            waitingCard = (u) => { clearTimeout(t); waitingCard = null; resolve(u) }
          })
        : null
      if (uid === null) {
        await setState('MISSED', slot)
        info('  🔴 kırmızı LED · LCD: "Doz kaçırıldı"')
        await sendEvent('DOSE_MISSED', slot, { scheduled: slotTime(slot) })
        await sleep(3000)
        return setState('IDLE', null)
      }
      if (uid === PATIENT_UID) return dispenseAndTake(slot, alertedAt)
      info(`  💳 kart okundu: ${uid} (kayıtsız)`)
      await setState('DENIED', slot)
      await sendEvent('RFID_DENIED', slot, { uid })
      await sleep(1500)
      await setState('ALERTING', slot)
    }
  },

  async sifirla() {
    const r = await rest('POST', 'rpc/reset_today', { p_device_id: DEVICE_ID })
    log(c.green, `Bugün sıfırlandı: ${r.deleted_events} olay silindi, ${r.reset_doses} doz "Bekliyor" yapıldı.`)
    // RPC cihaza RESET_TODAY komutu bıraktı; simülatör cihazın kendisi olduğu için hemen işle
    // (--once ile kapanmadan önce hafıza da temizlensin).
    await pollCommands()
  },
}

async function runScenario(name: string, slot: number) {
  busy = true
  const target = name === 'sifirla' ? today() : `${slotLabel(slot)}, ${doseKey(slot)}`
  console.log(`\n${c.bold}▶ Senaryo: ${name}${c.reset} ${c.dim}(${target})${c.reset}`)
  try {
    await scenarios[name](slot)
    console.log(`${c.bold}■ Senaryo bitti${c.reset}\n`)
  } catch (e) {
    fail(`Senaryo yarıda kaldı: ${(e as Error).message}`)
    await setState('IDLE', null).catch(() => {})
  } finally {
    busy = false
  }
}

// ---------------------------------------------------------------------------
// Komutlar: 2 sn'de bir bekleyenleri çek, uygula, done yap
// ---------------------------------------------------------------------------
async function markDone(id: number) {
  await rest('PATCH', `commands?id=eq.${id}`, { status: 'done' }, { Prefer: 'return=minimal' })
}

async function pollCommands() {
  let cmds: { id: number; type: string; payload: Record<string, unknown> }[]
  try {
    cmds = await rest('GET', `commands?device_id=eq.${DEVICE_ID}&status=eq.pending&order=id.asc&select=id,type,payload`)
  } catch (e) {
    return fail(`Komutlar okunamadı: ${(e as Error).message}`)
  }
  for (const cmd of cmds) {
    log(c.magenta, `  ↓ komut #${cmd.id} ${cmd.type} ${c.dim}${JSON.stringify(cmd.payload)}`)
    switch (cmd.type) {
      case 'DISPENSE_NOW': {
        if (waitingCard) { // saatinde ötüyor: uygulamadan gelen komut kart okutmak sayılır
          await markDone(cmd.id)
          waitingCard(PATIENT_UID)
          return
        }
        if (busy) { info('    (senaryo sürüyor, komut sonra işlenecek)'); return }
        const slot = Number(cmd.payload?.slot) || defaultSlot()
        await markDone(cmd.id)
        void runScenario('normal', slot)
        return // senaryo bitene kadar yeni komut alma
      }
      case 'SYNC_SCHEDULE':
        await syncSchedule()
        break
      case 'SET_DEMO_MODE': {
        demoMode = Boolean(cmd.payload?.enabled ?? !demoMode)
        await rest('PATCH', `devices?id=eq.${DEVICE_ID}`, { demo_mode: demoMode })
        log(c.green, `  Demo modu ${demoMode ? 'AÇIK (kısa zaman aşımları)' : 'KAPALI'}`)
        break
      }
      case 'RESET_TODAY':
        alertedToday.clear()
        memory = { date: today(), taken: {} }
        saveMemory(memory)
        await setState('IDLE', null)
        log(c.green, '  Cihaz hafızası temizlendi: bugün alınan doz yok.')
        break
      default:
        info(`    bilinmeyen komut, atlandı`)
    }
    await markDone(cmd.id)
  }
}

// ---------------------------------------------------------------------------
// Açılış
// ---------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2)
  const name = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a))
  const slotArg = args.includes('--slot') ? Number(args[args.indexOf('--slot') + 1]) : undefined
  const once = args.includes('--once')

  if (!SUPABASE_URL || !ANON_KEY) {
    fail('.env içinde VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY olmalı.')
    process.exit(1)
  }
  if (name && !scenarios[name]) {
    fail(`Bilinmeyen senaryo "${name}". Seçenekler: ${Object.keys(scenarios).join(', ')}`)
    process.exit(1)
  }

  console.log(`${c.bold}İlaç İstasyonu simülatörü${c.reset} · ${DEVICE_ID} · ${SUPABASE_URL}`)

  // Açılış kontrolü: x-device-id ile kendi satırımızı görebiliyor muyuz?
  try {
    const rows = await rest('GET', `devices?id=eq.${DEVICE_ID}&select=id,demo_mode`)
    if (!rows.length) {
      fail(`"${DEVICE_ID}" satırı görünmüyor. seed.sql çalıştı mı? x-device-id başlığı doğru mu?`)
      process.exit(1)
    }
    demoMode = rows[0].demo_mode
    if (args.includes('--demo') || args.includes('--demo-kapat')) {
      demoMode = args.includes('--demo')
      await rest('PATCH', `devices?id=eq.${DEVICE_ID}`, { demo_mode: demoMode })
    }
    info(`Demo modu: ${demoMode ? 'AÇIK (hatırlatma 1 dk, kaçırma 2 dk)' : 'kapalı (hatırlatma 10 dk, kaçırma 30 dk)'}`)
  } catch (e) {
    fail(`Supabase'e bağlanılamadı: ${(e as Error).message}`)
    process.exit(1)
  }

  await syncSchedule()
  await setState('IDLE', null)
  if (Object.keys(memory.taken).length) info(`Bugün alınmış dozlar (hafıza): ${JSON.stringify(memory.taken)}`)

  if (name) {
    await runScenario(name, slotArg ?? defaultSlot())
    if (once) process.exit(0)
  }

  info(`Cihaz çalışıyor: ${HEARTBEAT_MS / 1000} sn'de bir heartbeat, ${POLL_MS / 1000} sn'de bir komut. Çıkmak için Ctrl+C.`)
  setInterval(heartbeat, HEARTBEAT_MS)
  // Komut döngüsü: önceki tur bitmeden yenisi başlamasın
  const loop = async () => { await pollCommands(); setTimeout(loop, POLL_MS) }
  loop()
  setInterval(clockTick, 5000) // ESP32: RTC/NTP saatiyle programı karşılaştır
  clockTick()
  listenKeys()
}

/** İlaç saati geldi mi? (aynı dakika, bugün alınmamış, henüz ötülmemiş) */
function clockTick() {
  if (memory.date !== today()) { memory = { date: today(), taken: {} }; alertedToday.clear() }
  if (busy) return
  const now = hhmm()
  const due = schedule.find((s) => s.active && s.dose_time === now && !memory.taken[s.slot] && !alertedToday.has(doseKey(s.slot)))
  if (!due) return
  alertedToday.add(doseKey(due.slot))
  void runScenario('saat', due.slot)
}

/** Terminal tuşları: k = kayıtlı kart, y = tanınmayan kart (yalnızca kart beklenirken) */
function listenKeys() {
  if (!process.stdin.isTTY) return
  process.stdin.setRawMode(true)
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (key: string) => {
    if (key === '') process.emit('SIGINT')
    if (!waitingCard) return
    if (key === 'k') waitingCard(PATIENT_UID)
    if (key === 'y') waitingCard(UNKNOWN_UID)
  })
}

process.on('SIGINT', () => { console.log(`\n${c.dim}Simülatör kapandı (panelde 30 sn sonra "çevrimdışı" görünür).${c.reset}`); process.exit(0) })
main()
