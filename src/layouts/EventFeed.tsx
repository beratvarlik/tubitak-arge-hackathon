import { Activity, CalendarDays } from 'lucide-react'
import { usePatientToday } from '../lib/patientToday'
import { EmptyState, EventItem, Spinner } from '../ui'
import { eventText, isCritical, type Perspective } from '../lib/eventText'
import { istanbulHHMM } from '../lib/time'
import { useNow } from '../lib/hooks'

type Props = {
  perspective: Perspective
  /** Takipçi bakışında hastanın adı */
  patientName?: string
  /** Sıradaki dozları listenin başında soluk göster (hasta zaman çizelgesi) */
  showUpcoming?: boolean
}

/** Bugünün olay akışı, en yenisi üstte, kritikler kırmızı. Masaüstü sağ panel ve telefon "Olaylar" sekmesi. */
export function EventFeed({ perspective, patientName, showUpcoming = false }: Props) {
  const { events, meds, status, error, connection } = usePatientToday()
  const now = useNow(30_000)
  const labelFor = (slot: number | null) => meds.find((m) => m.slot === slot)?.label ?? 'İlaç'
  const nowHHMM = istanbulHHMM(now)
  const upcoming = showUpcoming ? meds.filter((m) => m.active && m.dose_time > nowHHMM) : []
  const live = connection === 'live'

  return (
    <>
      <div className="flex items-center justify-between px-5 pb-3 pt-7">
        <h2 className="flex items-center gap-2 text-lead font-semibold">
          {perspective === 'patient' ? (
            <CalendarDays className="size-5 text-accent" aria-hidden />
          ) : (
            <Activity className="size-5 text-accent" aria-hidden />
          )}
          {perspective === 'patient' ? 'Bugün' : 'Canlı olaylar'}
        </h2>
        <span
          className={`flex items-center gap-1.5 text-meta ${live ? 'text-status-done-ink' : 'text-ink-muted'}`}
          title={live ? 'Canlı bağlantı açık' : 'Bağlantı kuruluyor'}
        >
          <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-status-done' : 'bg-ink-faint'}`} />
          {connection === 'live' ? 'Canlı' : connection === 'reconnecting' ? 'Yeniden bağlanıyor' : 'Bağlanıyor'}
        </span>
      </div>

      {status === 'loading' ? (
        <Spinner />
      ) : status === 'error' ? (
        <EmptyState title="Olaylar yüklenemedi" description={error ?? undefined} />
      ) : (
        <ul className="flex-1 space-y-1 overflow-y-auto px-3 pb-6" aria-live="polite">
          {[...upcoming].reverse().map((m) => (
            <EventItem key={`u${m.slot}`} time={m.dose_time} text={`${m.label} ilacı · sırada`} muted />
          ))}
          {[...events].reverse().map((e) => (
            <EventItem
              key={e.id}
              time={istanbulHHMM(e.device_time)}
              text={eventText(e, { perspective, patientName, labelFor })}
              critical={isCritical(e.type)}
            />
          ))}
          {events.length === 0 && (
            <EmptyState title="Bugün henüz bir hareket yok" description="İstasyondaki her adım burada anında görünür." />
          )}
        </ul>
      )}
    </>
  )
}
