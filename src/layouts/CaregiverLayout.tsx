import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { RotateCw, TriangleAlert, UserSearch, WifiOff, X } from 'lucide-react'
import { AppShell } from './AppShell'
import { CAREGIVER_NAV } from './navs'
import { EventFeed } from './EventFeed'
import { useAuth } from '../lib/auth'
import { useCaregiverPatients, type FollowedPatient } from '../lib/caregiverPatients'
import { PatientTodayProvider, usePatientToday, type DeviceEvent } from '../lib/patientToday'
import { eventText, isCritical } from '../lib/eventText'
import { istanbulHHMM } from '../lib/time'
import { useBrowserOnline, useDeviceOnline, useIsDesktop } from '../lib/hooks'
import { Band, Button, Card, EmptyState, Spinner, useToast } from '../ui'

const SELECTED_KEY = 'takipci.secili-hasta'

const PatientCtx = createContext<FollowedPatient | null>(null)
/** Takipçi sayfalarında seçili hasta (ad, yaş, yakınlık) */
export function useSelectedPatient() {
  const p = useContext(PatientCtx)
  if (!p) throw new Error('useSelectedPatient, CaregiverLayout içinde kullanılmalı')
  return p
}

export const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] || 'Hasta'

/** /takipci/* : hasta listesi → seçili hastanın canlı verisi → kabuk */
export function CaregiverLayout() {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const { patients, status, reload } = useCaregiverPatients(profile!.id)
  const [params, setParams] = useSearchParams()
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(SELECTED_KEY))
  const selected = patients.find((p) => p.patientId === selectedId) ?? patients[0]

  const choose = (id: string) => {
    localStorage.setItem(SELECTED_KEY, id)
    setSelectedId(id)
  }

  // Bildirimden gelindiyse (/takipci?hasta=<id>) o hastayı seç, sonra adresi sadeleştir
  const fromLink = params.get('hasta')
  useEffect(() => {
    if (!fromLink || status !== 'ready') return
    if (patients.some((p) => p.patientId === fromLink)) choose(fromLink)
    setParams((p) => {
      p.delete('hasta')
      return p
    }, { replace: true })
  }, [fromLink, status])

  // Hasta yokken de Ayarlar (çıkış) açılabilsin
  const onSettings = pathname.startsWith('/takipci/ayarlar')

  if (!selected) {
    const body =
      status === 'loading' ? (
        <Spinner label="Takip ettikleriniz yükleniyor…" />
      ) : status === 'error' ? (
        <Card>
          <EmptyState
            title="Bilgiler yüklenemedi"
            description="İnternet bağlantınızı kontrol edip tekrar deneyin."
            action={<Button icon={<RotateCw className="size-5" />} onClick={reload}>Tekrar dene</Button>}
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={UserSearch}
            title="Henüz kimseyi takip etmiyorsunuz"
            description="Takip etmek istediğiniz kişiden, uygulamasındaki “Takipçi davet et” ile bir davet bağlantısı isteyin."
          />
        </Card>
      )
    return (
      <AppShell role="caregiver" nav={CAREGIVER_NAV} lastSeen={null}>
        {onSettings ? undefined : body}
      </AppShell>
    )
  }

  return (
    <PatientCtx.Provider value={selected}>
      <PatientTodayProvider key={selected.patientId} patientId={selected.patientId}>
        <CaregiverShell patients={patients} onChoose={choose} />
      </PatientTodayProvider>
    </PatientCtx.Provider>
  )
}

function CaregiverShell({ patients, onChoose }: { patients: FollowedPatient[]; onChoose: (id: string) => void }) {
  const patient = useSelectedPatient()
  const { device, status, connection } = usePatientToday()
  const browserOnline = useBrowserOnline()
  const lastSeen = status === 'loading' ? undefined : (device?.last_seen ?? null)

  return (
    <AppShell
      role="caregiver"
      nav={CAREGIVER_NAV}
      lastSeen={lastSeen}
      demoMode={device?.demo_mode}
      aside={<EventFeed perspective="caregiver" patientName={firstName(patient.fullName)} />}
      banner={
        <>
          {patients.length > 1 && <PatientPicker patients={patients} onChoose={onChoose} />}
          {!browserOnline && (
            <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
              İnternet bağlantınız yok. Bağlantı gelince bilgiler güncellenecek.
            </Band>
          )}
          {browserOnline && connection === 'reconnecting' && (
            <Band tone="gray" icon={<RotateCw className="size-6 shrink-0 animate-spin" />}>
              Yeniden bağlanıyor…
            </Band>
          )}
          <CriticalAlerts />
        </>
      }
    />
  )
}

/** Birden fazla hasta varsa: ad, yakınlık ve cihaz durumu */
function PatientPicker({ patients, onChoose }: { patients: FollowedPatient[]; onChoose: (id: string) => void }) {
  const current = useSelectedPatient()
  const { device } = usePatientToday()
  const liveOnline = useDeviceOnline(device?.last_seen)
  const staleOnline = (p: FollowedPatient) => Boolean(p.lastSeen) && Date.now() - Date.parse(p.lastSeen!) < 30_000

  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Takip edilen kişi">
      {patients.map((p) => {
        const active = p.patientId === current.patientId
        const online = active ? liveOnline : staleOnline(p)
        return (
          <button
            key={p.patientId}
            role="tab"
            aria-selected={active}
            onClick={() => onChoose(p.patientId)}
            className={`flex min-h-touch shrink-0 items-center gap-2 rounded-full border px-4 font-semibold transition-colors ${
              active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line bg-surface text-ink hover:bg-canvas'
            }`}
          >
            <span
              className={`size-2.5 rounded-full ${online ? 'bg-status-done' : 'bg-ink-faint'}`}
              aria-label={online ? 'İstasyon çevrimiçi' : 'İstasyon çevrimdışı'}
            />
            {p.fullName}
            <span className="font-normal text-ink-muted">· {p.relation}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * Kritik olay gelince: üstte kırmızı bant + toast; masaüstünde kısa uyarı sesi.
 * Yalnızca sayfa açıldıktan SONRA gelen olaylar uyarır (kopma sonrası yeniden çekilenler dahil).
 */
function CriticalAlerts() {
  const patient = useSelectedPatient()
  const { events, meds, status } = usePatientToday()
  const toast = useToast()
  const isDesktop = useIsDesktop()
  const seenMax = useRef<number | null>(null)
  const [alert, setAlert] = useState<DeviceEvent | null>(null)
  const labelFor = (slot: number | null) => meds.find((m) => m.slot === slot)?.label ?? 'İlaç'
  const textOf = (e: DeviceEvent) => eventText(e, { perspective: 'caregiver', patientName: firstName(patient.fullName), labelFor })

  useEffect(() => {
    if (status !== 'ready') return
    const maxId = events.reduce((m, e) => Math.max(m, e.id), 0)
    if (seenMax.current === null) {
      seenMax.current = maxId
      return
    }
    const fresh = events.filter((e) => e.id > seenMax.current! && isCritical(e.type))
    seenMax.current = Math.max(seenMax.current, maxId)
    const last = fresh.at(-1)
    if (!last) return
    setAlert(last)
    toast({ title: 'Dikkat', description: textOf(last), tone: 'danger', durationMs: 8000 })
    if (isDesktop) beep()
    // Yalnızca olay listesi değişince çalışır (textOf/toast her çizimde yeniden üretilir)
  }, [events, status])

  if (!alert) return null
  return (
    <Band
      tone="red"
      icon={<TriangleAlert className="size-6 shrink-0" />}
      action={
        <button
          onClick={() => setAlert(null)}
          className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-white/20"
          aria-label="Uyarıyı kapat"
        >
          <X className="size-5" />
        </button>
      }
    >
      <span className="tabular-nums opacity-90">{istanbulHHMM(alert.device_time)}</span> · {textOf(alert)}
    </Band>
  )
}

/** Kısa iki tonlu uyarı sesi (Web Audio; dosya gerekmez). Tarayıcı izin vermezse sessizce geçer. */
let audioCtx: AudioContext | null = null
function beep() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
    const t0 = audioCtx.currentTime
    ;[0, 0.22].forEach((offset, i) => {
      const osc = audioCtx!.createOscillator()
      const gain = audioCtx!.createGain()
      osc.frequency.value = i === 0 ? 880 : 660
      gain.gain.setValueAtTime(0.0001, t0 + offset)
      gain.gain.exponentialRampToValueAtTime(0.25, t0 + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18)
      osc.connect(gain).connect(audioCtx!.destination)
      osc.start(t0 + offset)
      osc.stop(t0 + offset + 0.2)
    })
  } catch {
    /* ses çalınamadı: bant ve toast yeterli */
  }
}
