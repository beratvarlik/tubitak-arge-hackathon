import { useEffect, useState } from 'react'

/** Belirli aralıklarla yeniden çizim için şimdiki zaman. */
export function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)')

/** Cihaz 30 sn'den uzun süredir sinyal göndermediyse çevrimdışı. */
export const DEVICE_OFFLINE_AFTER_MS = 30_000
export function useDeviceOnline(lastSeen: string | null | undefined) {
  const now = useNow(5000)
  return Boolean(lastSeen) && now - new Date(lastSeen!).getTime() < DEVICE_OFFLINE_AFTER_MS
}

/** Telefonun kendi internet bağlantısı */
export function useBrowserOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
