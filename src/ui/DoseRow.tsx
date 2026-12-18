import { STATUS_META, TONE_CLASSES, type DoseStatus } from '../lib/status'
import { StatusBadge } from './StatusBadge'
import { withLocative } from '../lib/time'

type Props = {
  label: string // Sabah / Öğle / Akşam
  time: string // planlanan saat, "08:00"
  drugName: string
  status: DoseStatus
  takenAt?: string
  delayMin?: number
  /** Ek açıklama, ör. "Su teyidi alınamadı" */
  note?: string
}

export function DoseRow({ label, time, drugName, status, takenAt, delayMin, note }: Props) {
  const tone = TONE_CLASSES[STATUS_META[status].tone]
  return (
    <div className="flex items-center gap-3 px-4 py-3 lg:px-5">
      <span className={`h-10 w-1.5 shrink-0 rounded-full transition-colors duration-300 ${tone.dot}`} aria-hidden />
      <div className="shrink-0 text-lead font-bold tabular-nums">{time}</div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{label}</div>
        <div className="break-words text-meta text-ink-muted">{drugName}</div>
        {takenAt && (
          <div className="text-meta font-semibold text-status-done-ink">
            {withLocative(takenAt)} alındı{delayMin ? ` · ${delayMin} dk gecikme` : ''}
          </div>
        )}
        {note && <div className="text-meta text-ink-muted">{note}</div>}
        {/* Dar ekranda rozet metnin altında, geniş ekranda sağda */}
        <StatusBadge status={status} className="mt-1.5 sm:hidden" />
      </div>
      <StatusBadge status={status} className="hidden sm:inline-flex" />
    </div>
  )
}
