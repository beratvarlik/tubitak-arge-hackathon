import { useNow } from '../lib/hooks'
import { timeAgo } from '../lib/date'

const OFFLINE_AFTER_MS = 30_000

/**
 * Cihaz canlılığı. lastSeen:
 *  - undefined → henüz bilgi yok ("Bağlanıyor")
 *  - null      → hiç görülmedi
 *  - tarih     → 30 sn'den eskiyse çevrimdışı
 */
export function OnlineBadge({ lastSeen, showAgo = false }: { lastSeen?: string | Date | null; showAgo?: boolean }) {
  const now = useNow(5000)

  let state: 'unknown' | 'online' | 'offline' = 'unknown'
  if (lastSeen === null) state = 'offline'
  else if (lastSeen) state = now - new Date(lastSeen).getTime() < OFFLINE_AFTER_MS ? 'online' : 'offline'

  const styles = {
    unknown: { cls: 'bg-canvas text-ink-muted', dot: 'bg-ink-faint', text: 'Bağlanıyor' },
    online: { cls: 'bg-status-done-soft text-status-done-ink', dot: 'bg-status-done animate-pulse', text: 'Çevrimiçi' },
    offline: { cls: 'bg-status-waiting-soft text-status-waiting-ink', dot: 'bg-status-waiting', text: 'Çevrimdışı' },
  }[state]

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-1 text-meta font-semibold ${styles.cls}`}>
      <span className={`size-2 rounded-full ${styles.dot}`} aria-hidden />
      İstasyon: {styles.text}
      {showAgo && lastSeen && state === 'offline' && <span className="font-normal">· {timeAgo(lastSeen)}</span>}
    </span>
  )
}
