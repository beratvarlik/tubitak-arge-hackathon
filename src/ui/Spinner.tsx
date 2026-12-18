import { LoaderCircle } from 'lucide-react'

export function Spinner({ label = 'Yükleniyor…', className = '' }: { label?: string; className?: string }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 py-8 text-ink-muted ${className}`}>
      <LoaderCircle className="size-5 animate-spin" aria-hidden />
      <span className="text-meta">{label}</span>
    </div>
  )
}
