import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type FollowedPatient = {
  linkId: number
  patientId: string
  fullName: string
  birthYear: number | null
  /** Takipçinin hastaya yakınlığı, ör. "Oğlu/Kızı" */
  relation: string
  lastSeen: string | null
}

/** Takipçinin izlediği hastalar (care_links) ve cihazlarının son sinyali. */
export function useCaregiverPatients(caregiverId: string) {
  const [patients, setPatients] = useState<FollowedPatient[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setStatus('loading')
      const links = await supabase
        .from('care_links')
        .select('id, relation, patient:profiles!care_links_patient_id_fkey(id, full_name, birth_year)')
        .eq('caregiver_id', caregiverId)
        .order('created_at')
      if (links.error) {
        console.error(links.error)
        if (!silent) setStatus('error')
        return
      }
      const rows = (links.data ?? []) as unknown as {
        id: number
        relation: string
        patient: { id: string; full_name: string; birth_year: number | null } | null
      }[]
      const ids = rows.flatMap((r) => (r.patient ? [r.patient.id] : []))
      const devs = ids.length
        ? await supabase.from('devices').select('patient_id, last_seen').in('patient_id', ids)
        : { data: [], error: null }
      const seen = new Map((devs.data ?? []).map((d) => [d.patient_id as string, d.last_seen as string | null]))
      setPatients(
        rows
          .filter((r) => r.patient)
          .map((r) => ({
            linkId: r.id,
            patientId: r.patient!.id,
            fullName: r.patient!.full_name || 'Hasta',
            birthYear: r.patient!.birth_year,
            relation: r.relation,
            lastSeen: seen.get(r.patient!.id) ?? null,
          })),
      )
      setStatus('ready')
    },
    [caregiverId],
  )

  useEffect(() => {
    load()
    // Seçici rozetleri için diğer hastaların cihaz durumunu ara ara tazele (seçili hasta zaten canlı)
    const t = setInterval(() => load(true), 30_000)
    return () => clearInterval(t)
  }, [load])

  return { patients, status, reload: () => load() }
}
