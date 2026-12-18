import { TriangleAlert } from 'lucide-react'

type Props = { time: string; text: string; critical?: boolean; muted?: boolean }

export function EventItem({ time, text, critical = false, muted = false }: Props) {
  return (
    <li
      className={`flex gap-3 rounded-xl px-3 py-2.5 ${critical ? 'bg-status-danger-soft text-status-danger-ink' : ''} ${
        muted ? 'text-ink-faint' : ''
      }`}
    >
      <time className="w-12 shrink-0 pt-px text-meta font-semibold tabular-nums text-ink-faint">{time}</time>
      <span className="flex-1">
        {critical && <TriangleAlert className="mr-1 inline size-[1.05em] -translate-y-px" aria-label="Kritik" />}
        {text}
      </span>
    </li>
  )
}
