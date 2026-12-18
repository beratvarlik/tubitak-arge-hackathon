import { Check } from 'lucide-react'
import type { DoseView } from '../../lib/doseView'
import type { DeviceEvent } from '../../lib/patientToday'
import { TONE_CLASSES, type StatusTone } from '../../lib/status'
import { istanbulHHMM, withLocative } from '../../lib/time'
import { StatusBadge } from '../../ui'

const STEPS: { type: string; label: string; tone: StatusTone }[] = [
  { type: 'REMINDER_STARTED', label: 'Uyarıldı', tone: 'alerting' },
  { type: 'COMPARTMENT_OPENED', label: 'Bölme açıldı', tone: 'open' },
  { type: 'PILL_TAKEN', label: 'İlaç alındı', tone: 'water' },
  { type: 'WATER_CONFIRMED', label: 'Su içildi', tone: 'done' },
]

/** Bir dozun adım adım ilerleyişi: Uyarıldı → Bölme açıldı → İlaç alındı → Su içildi */
export function DoseSteps({ view, events }: { view: DoseView; events: DeviceEvent[] }) {
  const mine = events.filter((e) => e.slot === view.med.slot)
  const times = STEPS.map((s) => mine.find((e) => e.type === s.type)?.device_time)
  const inProgress = ['alerting', 'dispensed', 'taken'].includes(view.status)
  const currentIdx = inProgress ? times.findIndex((t) => !t) : -1

  let footer = ''
  if (view.status === 'missed') footer = 'Bu doz kaçırıldı.'
  else if (view.status === 'completed') {
    footer = view.delayMin ? `Toplam gecikme: ${view.delayMin} dk` : 'Zamanında alındı'
    if (!view.water) footer += ' · su teyidi yok'
  } else if (mine.some((e) => e.type === 'PILL_NOT_TAKEN')) footer = 'Bölme açıldı ama ilaç alınmadı.'

  return (
    <li className="px-4 py-4 lg:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-lead font-bold tabular-nums">{view.med.dose_time}</span>
        <span className="font-semibold">{view.med.label}</span>
        <span className="text-ink-muted">{view.med.drug_name}</span>
        <StatusBadge status={view.status} className="ml-auto" />
      </div>

      <ol className="mt-3 grid grid-cols-4 gap-1">
        {STEPS.map((s, i) => {
          const t = times[i]
          const tone = TONE_CLASSES[s.tone]
          const current = i === currentIdx
          return (
            <li key={s.type} className="flex flex-col items-start gap-1">
              <div className="flex w-full items-center">
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-300 ${
                    t ? `${tone.dot} text-white` : current ? `animate-pulse ring-4 ${tone.ring} ${tone.soft}` : 'bg-line'
                  }`}
                >
                  {t && <Check className="size-4" aria-hidden />}
                </span>
                {i < STEPS.length - 1 && (
                  <span className={`h-0.5 flex-1 transition-colors duration-300 ${times[i + 1] ? TONE_CLASSES[STEPS[i + 1].tone].dot : 'bg-line'}`} />
                )}
              </div>
              <span className={`text-meta leading-tight ${t ? 'font-semibold text-ink' : 'text-ink-faint'}`}>{s.label}</span>
              <span className="text-meta tabular-nums text-ink-muted">{t ? istanbulHHMM(t) : current ? 'bekleniyor' : '—'}</span>
            </li>
          )
        })}
      </ol>

      {footer && (
        <p className={`mt-2 text-meta ${view.status === 'missed' ? 'font-semibold text-status-danger-ink' : 'text-ink-muted'}`}>
          {footer}
          {view.status === 'completed' && view.takenAt ? ` · ilaç ${withLocative(view.takenAt)} alındı` : ''}
        </p>
      )}
    </li>
  )
}
