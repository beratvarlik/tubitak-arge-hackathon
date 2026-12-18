import type { ReactNode } from 'react'

type Tone = 'gray' | 'yellow' | 'red'

const TONES: Record<Tone, string> = {
  gray: 'bg-status-waiting-soft text-status-waiting-ink',
  yellow: 'bg-status-open-soft text-status-open-ink',
  red: 'bg-status-danger text-white',
}

/** Sayfanın üstündeki uyarı bandı (çevrimdışı, bildirim izni, kritik olay). */
export function Band({ tone, icon, children, action }: { tone: Tone; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className={`flex items-center gap-3 rounded-xl px-4 py-3 font-semibold transition-colors duration-300 ${TONES[tone]}`}>
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  )
}
