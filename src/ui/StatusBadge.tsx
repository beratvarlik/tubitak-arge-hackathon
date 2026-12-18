import { STATUS_META, TONE_CLASSES, type DoseStatus } from '../lib/status'

/** Durum hiçbir zaman yalnızca renkle anlatılmaz: ikon + metin + renk. */
export function StatusBadge({ status, solid = false, className = '' }: { status: DoseStatus; solid?: boolean; className?: string }) {
  const meta = STATUS_META[status]
  const tone = TONE_CLASSES[meta.tone]
  const Icon = meta.icon
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-meta font-semibold transition-colors duration-300 ${
        solid ? tone.solid : `${tone.soft} ${tone.text}`
      } ${className}`}
    >
      <Icon className="size-[1.1em]" aria-hidden />
      {meta.label}
    </span>
  )
}
