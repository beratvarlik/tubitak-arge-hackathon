import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { istanbulDay, istanbulDayStartIso } from './time'
import { useNow } from './hooks'

// ---------------------------------------------------------------------------
// Satır tipleri (veritabanıyla aynı)
// ---------------------------------------------------------------------------
export type DbDoseStatus = 'pending' | 'alerting' | 'dispensed' | 'taken' | 'completed' | 'missed'

export type Medication = { id: number; slot: number; label: string; drug_name: string; dose_time: string; active: boolean }
export type DoseInstance = {
  dose_key: string
  slot: number | null
  status: DbDoseStatus
  scheduled_at: string | null
  taken_at: string | null
  water_confirmed: boolean
  delay_min: number | null
}
export type DeviceEvent = {
  id: number
  type: string
  slot: number | null
  dose_key: string | null
  device_time: string
  payload: Record<string, unknown> | null
}
export type Device = {
  id: string
  name: string
  last_seen: string | null
  state: string | null
  current_slot: number | null
  rssi: number | null
  demo_mode: boolean
}
export type CaregiverLink = { id: number; relation: string; caregiver: { full_name: string } | null }

export type Connection = 'connecting' | 'live' | 'reconnecting'

type Data = {
  day: string
  meds: Medication[]
  doses: Record<string, DoseInstance>
  events: DeviceEvent[]
  device: Device | null
  caregivers: CaregiverLink[]
}

type Value = Data & {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  connection: Connection
  reload: () => void
}

const Ctx = createContext<Value | null>(null)

export function usePatientToday() {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePatientToday, PatientTodayProvider içinde kullanılmalı')
  return v
}

const DOSE_COLS = 'dose_key, slot, status, scheduled_at, taken_at, water_confirmed, delay_min'
const EVENT_COLS = 'id, type, slot, dose_key, device_time, payload'
const DEVICE_COLS = 'id, name, last_seen, state, current_slot, rssi, demo_mode'

async function fetchAll(patientId: string, day: string): Promise<Data> {
  const [meds, doses, events, device, links] = await Promise.all([
    supabase.from('medications').select('id, slot, label, drug_name, dose_time, active').eq('patient_id', patientId).order('dose_time'),
    supabase.from('dose_instances').select(DOSE_COLS).eq('patient_id', patientId).like('dose_key', `${day}_slot%`),
    supabase.from('events').select(EVENT_COLS).eq('patient_id', patientId).gte('device_time', istanbulDayStartIso(day)).order('id'),
    supabase.from('devices').select(DEVICE_COLS).eq('patient_id', patientId).limit(1).maybeSingle(),
    supabase
      .from('care_links')
      .select('id, relation, caregiver:profiles!care_links_caregiver_id_fkey(full_name)')
      .eq('patient_id', patientId)
      .order('created_at'),
  ])
  const err = meds.error ?? doses.error ?? events.error ?? device.error ?? links.error
  if (err) throw err

  return {
    day,
    meds: (meds.data ?? []).map((m) => ({ ...m, dose_time: String(m.dose_time).slice(0, 5) })),
    doses: Object.fromEntries((doses.data ?? []).map((d) => [d.dose_key, d as DoseInstance])),
    events: (events.data ?? []) as DeviceEvent[],
    device: (device.data as Device | null) ?? null,
    caregivers: (links.data ?? []) as unknown as CaregiverLink[],
  }
}

/**
 * Hastanın bugünkü verisi + Realtime.
 *  - İlk açılışta tek seferde çekilir, sonra yalnızca değişiklikler eklenir.
 *  - Kanal her SUBSCRIBED olduğunda (ilk bağlantı ve kopma sonrası) sessizce yeniden çekilir:
 *    arada kaçan olay kalmaz.
 *  - Gün dönünce ve uygulama ön plana gelince (iOS PWA uykudan dönüş) yeniden çekilir.
 */
export function PatientTodayProvider({ patientId, children }: { patientId: string; children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null)
  const [status, setStatus] = useState<Value['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const dayRef = useRef(istanbulDay())
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(
    async (silent: boolean) => {
      const day = istanbulDay()
      dayRef.current = day
      if (!silent) setStatus('loading')
      try {
        const d = await fetchAll(patientId, day)
        setData(d)
        setStatus('ready')
        setError(null)
      } catch (e) {
        console.error('Hasta verisi yüklenemedi', e)
        setError('Veriler yüklenemedi. İnternet bağlantınızı kontrol edin.')
        // Sessiz yenilemede elde veri varsa ekranda kalsın
        setStatus((s) => (silent && s === 'ready' ? 'ready' : 'error'))
      }
    },
    [patientId],
  )

  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current)
    refetchTimer.current = setTimeout(() => load(true), 400)
  }, [load])

  useEffect(() => {
    load(false)
  }, [load])

  // Realtime
  useEffect(() => {
    const filter = `patient_id=eq.${patientId}`
    const channel = supabase
      .channel(`patient-today-${patientId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter }, ({ new: row }) => {
        const e = row as DeviceEvent & { device_time: string }
        if (!e.device_time || Date.parse(e.device_time) < Date.parse(istanbulDayStartIso(dayRef.current))) return
        setData((d) => (d && !d.events.some((x) => x.id === e.id) ? { ...d, events: [...d.events, e] } : d))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dose_instances', filter }, (p) => {
        if (p.eventType === 'DELETE') return scheduleRefetch()
        const row = p.new as DoseInstance
        if (!row.dose_key?.startsWith(dayRef.current)) return
        setData((d) => (d ? { ...d, doses: { ...d.doses, [row.dose_key]: row } } : d))
        // "Bugünü sıfırla": dozlar pending'e döner, olaylar silinir → olay listesini tazele
        if (row.status === 'pending') scheduleRefetch()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'devices', filter }, ({ new: row }) => {
        setData((d) => (d ? { ...d, device: { ...(d.device as Device), ...(row as Device) } } : d))
      })
      .subscribe((s) => {
        if (s === 'SUBSCRIBED') {
          setConnection('live')
          load(true)
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
          setConnection('reconnecting')
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [patientId, load, scheduleRefetch])

  // Ön plana dönüş ve gün değişimi
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && load(true)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [load])

  const now = useNow(30_000)
  useEffect(() => {
    if (istanbulDay(new Date(now)) !== dayRef.current) load(true)
  }, [now, load])

  const value: Value = {
    day: data?.day ?? dayRef.current,
    meds: data?.meds ?? [],
    doses: data?.doses ?? {},
    events: data?.events ?? [],
    device: data?.device ?? null,
    caregivers: data?.caregivers ?? [],
    status,
    error,
    connection,
    reload: () => load(false),
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
