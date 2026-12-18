import { useCallback, useEffect, useState } from 'react'
import { supabase, supabaseConfigured } from './supabase'

export type CihazDurumu = {
  id: number
  ilac_ver: boolean
}

export type IlacKaydi = {
  id: number
  kaynak: string | null
  created_at: string
}

export type RealtimeConnection = 'connecting' | 'live' | 'reconnecting'

/** Postgres `timestamp` (saat dilimsiz) gelirse UTC varsay, `timestamptz` varsa olduğu gibi çöz. */
export function parseRecordTimestamp(raw: string): Date {
  const normalized = /(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`
  return new Date(normalized)
}

const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function formatRecordDateTime(raw: string): string {
  const d = parseRecordTimestamp(raw)
  if (Number.isNaN(d.getTime())) return raw
  return dateTimeFmt.format(d)
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg.trim()) return msg
  }
  return fallback
}

/** `cihaz_durumu` tablosunda id = 1 satırını `ilac_ver = true` olarak günceller. */
export async function triggerIlacVer(): Promise<CihazDurumu> {
  if (!supabaseConfigured) {
    throw new Error('Supabase bağlantısı yapılandırılmamış (.env dosyasını kontrol edin).')
  }

  const { data, error } = await supabase
    .from('cihaz_durumu')
    .update({ ilac_ver: true })
    .eq('id', 1)
    .select('id, ilac_ver')
    .maybeSingle()

  if (error) {
    throw new Error(error.message || 'Komut gönderilirken bir hata oluştu.')
  }
  if (!data) {
    throw new Error('Cihaz durumu kaydı (id = 1) bulunamadı.')
  }

  return data as CihazDurumu
}

const KAYIT_LIMIT = 50

/**
 * `ilac_kayitlari` tablosunu en yeniden en eskiye çeker ve
 * Realtime `postgres_changes` (INSERT) olaylarını canlı dinler.
 */
export function useIlacKayitlari() {
  const [records, setRecords] = useState<IlacKaydi[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [connection, setConnection] = useState<RealtimeConnection>('connecting')

  const load = useCallback(async (silent: boolean) => {
    if (!supabaseConfigured) {
      setError('Supabase bağlantısı yapılandırılmamış (.env dosyasını kontrol edin).')
      setStatus('error')
      return
    }

    if (!silent) setStatus('loading')
    try {
      const { data, error: queryError } = await supabase
        .from('ilac_kayitlari')
        .select('id, kaynak, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(KAYIT_LIMIT)

      if (queryError) throw queryError

      setRecords((data ?? []) as IlacKaydi[])
      setError(null)
      setStatus('ready')
    } catch (err) {
      console.error('İlaç kayıtları yüklenemedi:', err)
      setError(getErrorMessage(err, 'Kayıtlar yüklenemedi. İnternet bağlantınızı kontrol edin.'))
      setStatus((prev) => (silent && prev === 'ready' ? 'ready' : 'error'))
    }
  }, [])

  useEffect(() => {
    load(false)
  }, [load])

  useEffect(() => {
    if (!supabaseConfigured) return

    const channel = supabase
      .channel('ilac-kayitlari-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ilac_kayitlari' },
        (payload) => {
          const incoming = payload.new as IlacKaydi
          setRecords((prev) => {
            if (prev.some((item) => item.id === incoming.id)) return prev
            return [incoming, ...prev].slice(0, KAYIT_LIMIT)
          })
        },
      )
      .subscribe((subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          setConnection('live')
          load(true)
        } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
          setConnection('reconnecting')
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [load])

  useEffect(() => {
    const onOnline = () => load(true)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load(true)
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  return {
    records,
    status,
    error,
    connection,
    reload: () => load(false),
  }
}
