import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react'

type Tone = 'info' | 'success' | 'danger'
type ToastItem = { id: number; title: string; description?: string; tone: Tone }
type ShowToast = (t: { title: string; description?: string; tone?: Tone; durationMs?: number }) => void

const ToastContext = createContext<ShowToast>(() => {})

export const useToast = () => useContext(ToastContext)

const toneStyle: Record<Tone, { cls: string; Icon: typeof Info }> = {
  info: { cls: 'border-line bg-surface text-ink', Icon: Info },
  success: { cls: 'border-status-done/30 bg-status-done-soft text-status-done-ink', Icon: CircleCheck },
  danger: { cls: 'border-status-danger/30 bg-status-danger-soft text-status-danger-ink', Icon: TriangleAlert },
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), [])

  const show = useCallback<ShowToast>(
    ({ title, description, tone = 'info', durationMs = 4000 }) => {
      const id = nextId++
      setItems((xs) => [...xs.slice(-2), { id, title, description, tone }])
      setTimeout(() => dismiss(id), durationMs)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 px-4 pt-[calc(env(safe-area-inset-top)+12px)] lg:items-end lg:px-6 lg:pt-6"
      >
        {items.map((t) => {
          const { cls, Icon } = toneStyle[t.tone]
          return (
            <div
              key={t.id}
              role={t.tone === 'danger' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border p-3 shadow-pop ${cls}`}
            >
              <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="flex-1">
                <p className="font-semibold">{t.title}</p>
                {t.description && <p className="text-meta opacity-90">{t.description}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} className="-m-1 grid size-8 place-items-center rounded-lg opacity-70 hover:opacity-100" aria-label="Kapat">
                <X className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
